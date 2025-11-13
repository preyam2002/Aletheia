// Seal client for decrypting evidence in oracle service
// Uses @mysten/seal SDK for identity-based decryption

import { SuiClient } from '@mysten/sui/client';

export interface EncryptedData {
  encryptedObject: string; // Base64 encoded encrypted object
  key: string; // Base64 encoded encryption key
  metadata: {
    encryptedFor: string;
    marketId?: string;
    timestamp: number;
    packageId: string;
    id: string;
  };
}

/**
 * Decrypt evidence that was encrypted with Seal
 * Oracle must have access granted by on-chain policy
 */
export async function decryptEvidence(
  encryptedData: EncryptedData,
  _suiClient: SuiClient
): Promise<string> {
  console.log('🔓 Decrypting evidence with Seal...');

  try {
    // Import Seal SDK
    const seal = await import('@mysten/seal');
    const { AesGcm256, EncryptedObject } = seal;

    // Convert back from base64
    const encryptedObjectBytes = Uint8Array.from(
      Buffer.from(encryptedData.encryptedObject, 'base64')
    );
    const keyBytes = Uint8Array.from(
      Buffer.from(encryptedData.key, 'base64')
    );

    // Parse encrypted object to get ciphertext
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
    throw new Error(`Failed to decrypt evidence: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
