/**
 * Private Market Client
 *
 * Handles interaction with TEE-based private markets:
 * 1. User encrypts trade with SEAL
 * 2. User submits ONLY encrypted data to chain (no derived keys!)
 * 3. Nautilus TEE watches for event, decrypts, executes LMSR
 * 4. TEE submits signed state update to chain
 *
 * Privacy: Trade details NEVER appear on-chain in plaintext
 */

import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4001';
const ENCLAVE_URL = process.env.NEXT_PUBLIC_ENCLAVE_URL || 'http://localhost:3001';

// ========== Types ==========

export interface PrivateTradeData {
  outcomeIndex: number; // 0-9 for multi-outcome markets
  amount: number; // in MIST
}

export interface EncryptedTradeResult {
  encryptedBytes: Uint8Array;
  encryptionId: Uint8Array;
}

export interface ClaimApproval {
  marketId: string;
  user: string;
  amount: number;
  nonce: number;
  timestampMs: number;
  signature: Uint8Array;
}

export interface UserPosition {
  marketId: string;
  user: string;
  shares: number[];
  totalCost: number;
  found: boolean;
}

export interface MarketState {
  marketId: string;
  probabilities: number[];
  totalVolume: number;
  tradeCount: number;
  isResolved: boolean;
  winningOutcome?: number;
}

// ========== SEAL Encryption ==========

/**
 * Encrypt trade data for private market
 * Uses SEAL threshold encryption - only TEE can decrypt
 */
export async function encryptPrivateTrade(
  trade: PrivateTradeData,
  marketId: string,
  suiClient: SuiClient
): Promise<EncryptedTradeResult> {
  try {
    // Import SEAL SDK
    const seal = await import('@mysten/seal');
    const { AesGcm256, getAllowlistedKeyServers, retrieveKeyServers } = seal;

    // Get network
    const network = process.env.NEXT_PUBLIC_SUI_NETWORK || 'testnet';
    const sealNetwork = network === 'mainnet' ? 'mainnet' : 'testnet';

    // Get SEAL key servers
    const keyServerObjectIds = getAllowlistedKeyServers(sealNetwork as any);
    const keyServers = await retrieveKeyServers({
      objectIds: keyServerObjectIds,
      client: suiClient,
    });

    if (keyServers.length === 0) {
      throw new Error('No SEAL key servers available');
    }

    // Generate unique encryption ID
    const encryptionId = new Uint8Array(32);
    const timestamp = BigInt(Date.now());
    const view = new DataView(encryptionId.buffer);
    view.setBigUint64(0, timestamp, false);
    crypto.getRandomValues(encryptionId.subarray(8));

    // Encode trade data: [outcome_index (1 byte), amount (8 bytes LE)]
    const tradeBytes = new Uint8Array(9);
    tradeBytes[0] = trade.outcomeIndex;
    const amountView = new DataView(tradeBytes.buffer, 1, 8);
    amountView.setBigUint64(0, BigInt(Math.floor(trade.amount)), true);

    console.log('Trade data:', {
      outcomeIndex: trade.outcomeIndex,
      amount: trade.amount,
      bytes: Array.from(tradeBytes),
    });

    // Get package ID for access control
    const packageId = process.env.NEXT_PUBLIC_PRIVATE_MARKET_PACKAGE_ID || '';
    const packageIdBytes = hexToBytes(packageId);

    // AAD includes market ID for binding
    const aad = new TextEncoder().encode(`aletheia:private:${marketId}`);

    // Encrypt
    const encryptionInput = new AesGcm256(tradeBytes, aad);
    const threshold = 2;

    const result = await seal.encrypt({
      keyServers: keyServers.slice(0, Math.min(3, keyServers.length)),
      threshold: Math.min(threshold, keyServers.length),
      packageId: packageIdBytes,
      id: encryptionId,
      encryptionInput,
    });

    console.log('Trade encrypted with SEAL');

    return {
      encryptedBytes: new Uint8Array(result.encryptedObject),
      encryptionId,
    };
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error(
      `Failed to encrypt trade: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

// ========== Transaction Building ==========

/**
 * Build transaction to submit encrypted trade
 * This ONLY submits encrypted data - NO derived keys!
 * The TEE will process it asynchronously
 */
export function buildSubmitTradeTransaction(
  tx: Transaction,
  marketId: string,
  encryptedData: Uint8Array,
  encryptionId: Uint8Array,
  paymentAmount: bigint,
  packageId: string
): Transaction {
  // Split payment from gas
  const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(paymentAmount)]);

  // Call submit_encrypted_trade
  tx.moveCall({
    target: `${packageId}::private_market::submit_encrypted_trade`,
    arguments: [
      tx.object(marketId),
      tx.pure.vector('u8', Array.from(encryptedData)),
      tx.pure.vector('u8', Array.from(encryptionId)),
      paymentCoin,
    ],
  });

  return tx;
}

/**
 * Build transaction to claim winnings with TEE signature
 */
export function buildClaimTransaction(
  tx: Transaction,
  marketId: string,
  enclaveId: string,
  configId: string,
  claim: ClaimApproval,
  packageId: string
): Transaction {
  tx.moveCall({
    target: `${packageId}::private_market::claim_winnings`,
    arguments: [
      tx.object(marketId),
      tx.object(enclaveId),
      tx.object(configId),
      tx.pure.u64(claim.amount),
      tx.pure.u64(claim.nonce),
      tx.pure.u64(claim.timestampMs),
      tx.pure.vector('u8', Array.from(claim.signature)),
    ],
  });

  return tx;
}

// ========== TEE Interaction ==========

/**
 * Get user position from TEE
 * Positions are tracked inside the TEE, not on-chain
 */
export async function getPositionFromTee(
  marketId: string,
  userAddress: string
): Promise<UserPosition> {
  const response = await fetch(
    `${ENCLAVE_URL}/position/${marketId}/${userAddress}`
  );

  if (!response.ok) {
    throw new Error(`Failed to get position: ${response.statusText}`);
  }

  const data = await response.json();
  return {
    marketId: data.market_id,
    user: data.user,
    shares: data.shares,
    totalCost: data.total_cost,
    found: data.found,
  };
}

/**
 * Request claim approval from TEE
 * TEE verifies position and signs claim authorization
 */
export async function requestClaimApproval(
  marketId: string,
  userAddress: string
): Promise<ClaimApproval> {
  const response = await fetch(
    `${ENCLAVE_URL}/claim/${marketId}/${userAddress}`
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to get claim approval');
  }

  const data = await response.json();
  return {
    marketId: data.market_id,
    user: data.user,
    amount: data.amount,
    nonce: data.nonce,
    timestampMs: data.timestamp_ms,
    signature: new Uint8Array(data.signature),
  };
}

/**
 * Get TEE public key for verification
 */
export async function getEnclavePublicKey(): Promise<string> {
  const response = await fetch(`${ENCLAVE_URL}/public_key`);

  if (!response.ok) {
    throw new Error('Failed to get enclave public key');
  }

  const data = await response.json();
  return data.public_key;
}

// ========== Utilities ==========

function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.replace('0x', '');
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return (
    '0x' +
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  );
}

// ========== Price Estimation ==========

/**
 * Estimate trade cost before submission
 * Uses backend LMSR calculation (aggregate state is public)
 */
export async function estimateTradeCost(
  marketId: string,
  outcomeIndex: number,
  shares: number
): Promise<{ cost: number; fee: number; total: number; estimatedCost: number; newProbability: number }> {
  const response = await fetch(
    `${BACKEND_URL}/api/sealed-markets/${marketId}/estimate-cost`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome: outcomeIndex, amount: shares }),
    }
  );

  if (!response.ok) {
    throw new Error('Failed to estimate cost');
  }

  const data = await response.json();
  return {
    cost: data.estimatedCost,
    fee: data.estimatedCost * 0.01, // 1% fee estimate
    total: data.estimatedCost * 1.01,
    estimatedCost: data.estimatedCost,
    newProbability: data.newProbability,
  };
}

/**
 * Get position via backend (which proxies to TEE)
 */
export async function getPositionFromBackend(
  marketId: string,
  userAddress: string
): Promise<UserPosition> {
  const response = await fetch(
    `${BACKEND_URL}/api/sealed-markets/${marketId}/position/${userAddress}`
  );

  if (!response.ok) {
    return {
      marketId,
      user: userAddress,
      shares: [0, 0],
      totalCost: 0,
      found: false,
    };
  }

  const data = await response.json();
  return {
    marketId: data.marketId,
    user: data.user || userAddress,
    shares: [data.yesShares || 0, data.noShares || 0],
    totalCost: data.totalInvested || 0,
    found: (data.yesShares > 0 || data.noShares > 0),
  };
}
