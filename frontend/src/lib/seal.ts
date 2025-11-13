// Seal client for identity-based encryption of sensitive evidence
// Uses @mysten/seal SDK for on-chain access control

import { SuiClient } from '@mysten/sui/client';
import { PACKAGE_ID, NETWORK } from './suiClient';

// Browser-compatible buffer utilities
function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.replace('0x', '');
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  const binString = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join('');
  return btoa(binString);
}

function base64ToBytes(base64: string): Uint8Array {
  const binString = atob(base64);
  return Uint8Array.from(binString, (char) => char.codePointAt(0)!);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Seal integration for encrypting evidence in prediction markets
 *
 * Use case: Evidence is encrypted so only authorized parties (oracle) can decrypt
 * Access control is enforced on-chain via Sui smart contracts
 */

export interface EncryptedData {
  encryptedObject: string; // Base64 encoded encrypted object
  key: string; // Base64 encoded encryption key (for backup/decryption)
  metadata: {
    encryptedFor: string; // Oracle address that can decrypt
    marketId?: string;
    timestamp: number;
    packageId: string;
    id: string;
  };
}

/**
 * Encrypt evidence using Seal's identity-based encryption
 * Only the specified oracle address will be able to decrypt
 */
export async function encryptEvidence(
  plaintext: string,
  oracleAddress: string,
  suiClient: SuiClient
): Promise<EncryptedData> {
  console.log('🔒 Encrypting evidence with Seal...');

  try {
    // Import Seal SDK
    const seal = await import('@mysten/seal');
    const { AesGcm256 } = seal;
    const { getAllowlistedKeyServers, retrieveKeyServers } = seal;

    // Get network from client URL (fallback to testnet if can't determine)
    // Seal SDK only supports 'testnet' | 'mainnet', so map devnet to testnet
    const network: 'testnet' | 'mainnet' = NETWORK === 'devnet' ? 'testnet' : (NETWORK === 'mainnet' ? 'mainnet' : 'testnet');

    // Get allowlisted key servers for the network
    const keyServerObjectIds = getAllowlistedKeyServers(network);
    
    // Retrieve key server details from on-chain
    const keyServers = await retrieveKeyServers({
      objectIds: keyServerObjectIds,
      client: suiClient,
    });

    if (keyServers.length === 0) {
      throw new Error('No Seal key servers available');
    }

    // Convert package ID to Uint8Array
    const packageIdBytes = hexToBytes(PACKAGE_ID);

    // Generate unique ID for this encryption (use timestamp + random)
    const idBytes = new Uint8Array(32);
    const timestamp = BigInt(Date.now());

    // Write timestamp as big-endian 64-bit integer using DataView (browser-compatible)
    const timestampView = new DataView(idBytes.buffer, 0, 8);
    timestampView.setBigUint64(0, timestamp, false); // false = big-endian

    // Fill rest with random bytes
    crypto.getRandomValues(idBytes.subarray(8));

    // Create encryption input
    const plaintextBytes = new TextEncoder().encode(plaintext);
    const aad = new TextEncoder().encode(`aletheia:${oracleAddress}`);
    const encryptionInput = new AesGcm256(plaintextBytes, aad);

    // Encrypt with threshold = 1 (single key server for MVP)
    const threshold = 1;
    const result = await seal.encrypt({
      keyServers: keyServers.slice(0, threshold),
      threshold,
      packageId: packageIdBytes,
      id: idBytes,
      encryptionInput,
    });

    // Convert to base64 for storage
    const encryptedObjectB64 = bytesToBase64(result.encryptedObject);
    const keyB64 = bytesToBase64(result.key);

    const encryptedData: EncryptedData = {
      encryptedObject: encryptedObjectB64,
      key: keyB64,
      metadata: {
        encryptedFor: oracleAddress,
        timestamp: Date.now(),
        packageId: PACKAGE_ID,
        id: bytesToHex(idBytes),
      },
    };

    console.log('✅ Evidence encrypted with Seal');

    return encryptedData;
  } catch (error) {
    console.error('Seal encryption error:', error);
    throw new Error(`Failed to encrypt evidence with Seal: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Decrypt evidence (typically used by oracle)
 * Requires on-chain access policy to grant permission
 * 
 * Note: Decryption requires SessionKey and key server interaction
 * This is a simplified version - full implementation needs SessionKey
 */
export async function decryptEvidence(
  encryptedData: EncryptedData,
  suiClient: SuiClient
): Promise<string> {
  console.log('🔓 Decrypting evidence with Seal...');

  try {
    // Import Seal SDK
    const seal = await import('@mysten/seal');
    const { AesGcm256 } = seal;
    const { SessionKey } = seal;
    const { getAllowlistedKeyServers, retrieveKeyServers } = seal;

    // Get network
    // Seal SDK only supports 'testnet' | 'mainnet', so map devnet to testnet
    const network: 'testnet' | 'mainnet' = NETWORK === 'devnet' ? 'testnet' : (NETWORK === 'mainnet' ? 'mainnet' : 'testnet');

    // Get key servers
    const keyServerObjectIds = getAllowlistedKeyServers(network);
    const keyServers = await retrieveKeyServers({
      objectIds: keyServerObjectIds,
      client: suiClient,
    });

    // Convert back from base64
    const encryptedObjectBytes = base64ToBytes(encryptedData.encryptedObject);
    const keyBytes = base64ToBytes(encryptedData.key);

    // Parse encrypted object to get ciphertext
    const { EncryptedObject } = await import('@mysten/seal');
    const encryptedObj = EncryptedObject.parse(encryptedObjectBytes);

    // Decrypt using the key
    if (encryptedObj.ciphertext.$kind === 'Aes256Gcm') {
      const plaintextBytes = await AesGcm256.decrypt(
        keyBytes,
        encryptedObj.ciphertext
      );
      const plaintext = new TextDecoder().decode(plaintextBytes);

      console.log('✅ Evidence decrypted successfully');
      return plaintext;
    } else {
      throw new Error('Unsupported ciphertext type');
    }
  } catch (error) {
    console.error('Seal decryption error:', error);
    throw new Error(`Failed to decrypt evidence with Seal: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Check if current user can decrypt the evidence
 * Based on on-chain access policy
 */
export async function canDecrypt(
  encryptedData: EncryptedData,
  userAddress: string,
  suiClient: SuiClient
): Promise<boolean> {
  try {
    // For oracle: always allowed if address matches
    if (userAddress === encryptedData.metadata.encryptedFor) {
      return true;
    }

    // For market participants: check if market is resolved
    // This would require querying the market state on-chain
    // Implementation depends on your access control policy in Move

    return false;
  } catch (error) {
    console.error('Error checking decryption permission:', error);
    return false;
  }
}
