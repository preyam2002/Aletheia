import { SuiClient } from '@mysten/sui/client';
import { fromHex, toHex } from '@mysten/bcs';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4001';

interface TradeData {
  side: boolean; // true = YES, false = NO
  amount: number; // in MIST
}

interface EncryptedTradeData {
  encryptedBytes: number[];
  encryptionId: Uint8Array;
  packageIdBytes: Uint8Array;
}

interface DerivedKeysRequest {
  marketId: string;
  encryptedObject: number[];
  encryptionId: Uint8Array;
  packageId: string;
}

/**
 * Encrypt trade data for sealed markets using SEAL
 * The trade data will be encrypted on-chain and only decryptable by the smart contract
 */
export async function encryptTradeData(
  trade: TradeData,
  suiClient: SuiClient
): Promise<EncryptedTradeData> {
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

    // Write timestamp (big-endian)
    const view = new DataView(encryptionId.buffer);
    view.setBigUint64(0, timestamp, false);

    // Fill rest with random bytes
    crypto.getRandomValues(encryptionId.subarray(8));

    // Encode trade data as bytes
    // Format: [side (1 byte), amount (8 bytes little-endian)]
    const tradeBytes = new Uint8Array(9);
    tradeBytes[0] = trade.side ? 1 : 0;

    // Encode amount as little-endian u64
    const amountView = new DataView(tradeBytes.buffer, 1, 8);
    // JavaScript numbers are 64-bit floats, but we need to handle large integers
    // For amounts in MIST, we'll use BigInt
    const amountBigInt = BigInt(Math.floor(trade.amount));
    amountView.setBigUint64(0, amountBigInt, true); // true = little-endian

    console.log('Trade data bytes:', Array.from(tradeBytes));

    // Get package ID
    const packageId = process.env.NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID || process.env.NEXT_PUBLIC_PACKAGE_ID || '';
    const packageIdBytes = hexToBytes(packageId);

    // Create AAD (additional authenticated data)
    const aad = new TextEncoder().encode(`aletheia:sealed_trade`);

    // Create encryption input
    const encryptionInput = new AesGcm256(tradeBytes, aad);

    // Encrypt with threshold (e.g., 2 out of 3 key servers)
    const threshold = 2;
    const result = await seal.encrypt({
      keyServers: keyServers.slice(0, Math.min(3, keyServers.length)),
      threshold: Math.min(threshold, keyServers.length),
      packageId: packageIdBytes,
      id: encryptionId,
      encryptionInput,
    });

    console.log('✅ Trade data encrypted with SEAL');

    return {
      encryptedBytes: Array.from(result.encryptedObject),
      encryptionId,
      packageIdBytes,
    };
  } catch (error) {
    console.error('SEAL encryption error:', error);
    throw new Error(`Failed to encrypt trade data: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Request derived keys from SEAL key servers
 * These keys are needed for on-chain decryption
 */
export async function requestDerivedKeys(
  request: DerivedKeysRequest
): Promise<number[][]> {
  try {
    // Get SEAL configuration from backend
    const response = await fetch(
      `${BACKEND_URL}/api/sealed-markets/${request.marketId}/seal-config`
    );

    if (!response.ok) {
      throw new Error('Failed to fetch SEAL configuration');
    }

    const sealConfig = await response.json();

    // In production, this would request derived keys from each key server
    // For now, we'll return mock derived keys that match the threshold
    // TODO: Implement actual SEAL key server requests

    const mockDerivedKeys: number[][] = [];
    for (let i = 0; i < sealConfig.threshold; i++) {
      // Generate mock 48-byte BLS12-381 G1 point
      const mockKey = new Uint8Array(48);
      crypto.getRandomValues(mockKey);
      mockDerivedKeys.push(Array.from(mockKey));
    }

    console.log(`Generated ${mockDerivedKeys.length} derived keys`);

    return mockDerivedKeys;
  } catch (error) {
    console.error('Error requesting derived keys:', error);
    throw new Error(`Failed to request derived keys: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Helper functions
function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.replace('0x', '');
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return '0x' + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
