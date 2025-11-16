/**
 * SEAL-encrypted comments for premium content
 * Uses SEAL (Sui Encrypted Archive Layer) for identity-based encryption
 * Comment content is encrypted with AES, and the AES key is encrypted with SEAL
 * for each authorized recipient (author and purchasers)
 */

import { SuiClient } from '@mysten/sui/client';
import { encryptEvidence, decryptEvidence, EncryptedData } from './seal';
import { suiClient } from './suiClient';

export interface EncryptedComment {
  encryptedContent: string; // Base64 encoded AES-encrypted content
  iv: string; // Base64 encoded IV for AES encryption
  sealKeyBlobId?: string; // Walrus CID for SEAL-encrypted key (for author)
  keyHint: string; // Hash for verification
}

export interface CommentEncryptionResult {
  encrypted: EncryptedComment;
  aesKey: string; // Base64 AES key (for encrypting with SEAL for purchasers)
}

/**
 * Encrypt comment content for premium comments using SEAL
 * Returns encrypted content and AES key (which will be encrypted with SEAL for purchasers)
 */
export async function encryptComment(
  plaintext: string,
  authorAddress: string
): Promise<CommentEncryptionResult> {
  try {
    console.log('🔒 Encrypting comment with SEAL...');

    // Step 1: Encrypt content with AES (symmetric encryption)
    const aesKey = await crypto.subtle.generateKey(
      {
        name: 'AES-GCM',
        length: 256,
      },
      true,
      ['encrypt', 'decrypt']
    );

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoder = new TextEncoder();
    const data = encoder.encode(plaintext);

    const ciphertext = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      aesKey,
      data
    );

    // Export AES key
    const exportedKey = await crypto.subtle.exportKey('raw', aesKey);
    const keyBytes = new Uint8Array(exportedKey);
    const aesKeyBase64 = bytesToBase64(keyBytes);

    // Step 2: Encrypt AES key with SEAL for author (so author can always decrypt)
    const sealEncryptedKey = await encryptEvidence(
      aesKeyBase64,
      authorAddress,
      suiClient
    );

    // Create key hint (first 8 bytes of SHA-256 hash)
    const keyHash = await crypto.subtle.digest('SHA-256', keyBytes);
    const keyHint = bytesToBase64(new Uint8Array(keyHash).slice(0, 8));

    return {
      encrypted: {
        encryptedContent: bytesToBase64(new Uint8Array(ciphertext)),
        iv: bytesToBase64(iv),
        keyHint,
      },
      aesKey: aesKeyBase64,
    };
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt comment with SEAL');
  }
}

/**
 * Encrypt AES key with SEAL for a purchaser
 * This is called when a user purchases access to an encrypted comment
 */
export async function encryptKeyForPurchaser(
  aesKeyBase64: string,
  purchaserAddress: string
): Promise<EncryptedData> {
  try {
    console.log(`🔒 Encrypting comment key with SEAL for purchaser ${purchaserAddress}...`);
    return await encryptEvidence(aesKeyBase64, purchaserAddress, suiClient);
  } catch (error) {
    console.error('Error encrypting key for purchaser:', error);
    throw new Error('Failed to encrypt key for purchaser');
  }
}

/**
 * Decrypt comment content using SEAL-encrypted key
 */
export async function decryptComment(
  encrypted: EncryptedComment,
  sealEncryptedKey: EncryptedData,
  suiClient: SuiClient
): Promise<string> {
  try {
    console.log('🔓 Decrypting comment with SEAL...');

    // Step 1: Decrypt AES key using SEAL
    const aesKeyBase64 = await decryptEvidence(sealEncryptedKey, suiClient);

    // Step 2: Decrypt content using AES key
    const keyBytes = base64ToBytes(aesKeyBase64);
    const iv = base64ToBytes(encrypted.iv);
    const ciphertext = base64ToBytes(encrypted.encryptedContent);

    const key = await crypto.subtle.importKey(
      'raw',
      keyBytes.buffer as ArrayBuffer,
      {
        name: 'AES-GCM',
        length: 256,
      },
      false,
      ['decrypt']
    );

    const plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv.buffer as ArrayBuffer,
      },
      key,
      ciphertext.buffer as ArrayBuffer
    );

    const decoder = new TextDecoder();
    return decoder.decode(plaintext);
  } catch (error) {
    console.error('Decryption error:', error);
    throw new Error('Failed to decrypt comment');
  }
}

// Utility functions
function bytesToBase64(bytes: Uint8Array): string {
  const binString = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join('');
  return btoa(binString);
}

function base64ToBytes(base64: string): Uint8Array {
  const binString = atob(base64);
  const bytes = new Uint8Array(binString.length);
  for (let i = 0; i < binString.length; i++) {
    bytes[i] = binString.charCodeAt(i);
  }
  return bytes;
}
