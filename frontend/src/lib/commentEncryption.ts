/**
 * Simple encryption for premium comments
 * Uses AES-GCM with a random key stored encrypted per purchaser
 */

interface EncryptedComment {
  encryptedContent: string; // Base64 encoded ciphertext
  iv: string; // Base64 encoded IV
  keyHint: string; // Hash for verification
}

/**
 * Encrypt comment content for premium comments
 * Returns encrypted content and encryption key
 */
export async function encryptComment(plaintext: string): Promise<{
  encrypted: EncryptedComment;
  key: string; // Base64 key to be stored on Walrus for purchasers
}> {
  try {
    // Generate random encryption key
    const key = await crypto.subtle.generateKey(
      {
        name: 'AES-GCM',
        length: 256,
      },
      true,
      ['encrypt', 'decrypt']
    );

    // Generate random IV
    const iv = crypto.getRandomValues(new Uint8Array(12));

    // Encrypt the plaintext
    const encoder = new TextEncoder();
    const data = encoder.encode(plaintext);

    const ciphertext = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      key,
      data
    );

    // Export key to raw format
    const exportedKey = await crypto.subtle.exportKey('raw', key);
    const keyBytes = new Uint8Array(exportedKey);

    // Create key hint (first 8 bytes of SHA-256 hash)
    const keyHash = await crypto.subtle.digest('SHA-256', keyBytes);
    const keyHint = bytesToBase64(new Uint8Array(keyHash).slice(0, 8));

    return {
      encrypted: {
        encryptedContent: bytesToBase64(new Uint8Array(ciphertext)),
        iv: bytesToBase64(iv),
        keyHint,
      },
      key: bytesToBase64(keyBytes),
    };
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt comment');
  }
}

/**
 * Decrypt comment content with provided key
 */
export async function decryptComment(
  encrypted: EncryptedComment,
  keyBase64: string
): Promise<string> {
  try {
    // Decode key and IV
    const keyBytes = base64ToBytes(keyBase64);
    const iv = base64ToBytes(encrypted.iv);
    const ciphertext = base64ToBytes(encrypted.encryptedContent);

    // Import key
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

    // Decrypt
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
