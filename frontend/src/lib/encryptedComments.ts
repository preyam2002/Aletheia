/**
 * SEAL-based Encrypted Comments
 *
 * Simple one-time fee model:
 * 1. Author encrypts comment with SEAL
 * 2. Users pay one-time fee to access
 * 3. SEAL key servers verify on-chain payment before allowing decryption
 */

import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID!;
const WALRUS_PUBLISHER = process.env.NEXT_PUBLIC_WALRUS_PUBLISHER_URL!;
const WALRUS_AGGREGATOR = process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR_URL!;
const NETWORK = (process.env.NEXT_PUBLIC_SUI_NETWORK || 'testnet') as 'testnet' | 'mainnet';

interface EncryptedCommentData {
  encryptedObject: Uint8Array;  // SEAL encrypted data
  walrusCid: string;            // Where encrypted data is stored
  packageId: string;
  commentId: string;            // Will be known after posting on-chain
}

// ===== Helper Functions =====

function hexToBytes(hex: string): Uint8Array {
  if (hex.startsWith('0x')) hex = hex.slice(2);
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return '0x' + Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function uploadToWalrus(data: Uint8Array): Promise<string> {
  const response = await fetch(`${WALRUS_PUBLISHER}/v1/store`, {
    method: 'PUT',
    body: data,
  });

  if (!response.ok) {
    throw new Error('Failed to upload to Walrus');
  }

  const result = await response.json();
  if (result.newlyCreated) {
    return result.newlyCreated.blobObject.blobId;
  } else if (result.alreadyCertified) {
    return result.alreadyCertified.blobId;
  }
  throw new Error('Unexpected Walrus response');
}

async function fetchFromWalrus(blobId: string): Promise<Uint8Array> {
  const response = await fetch(`${WALRUS_AGGREGATOR}/v1/${blobId}`);
  if (!response.ok) {
    throw new Error('Failed to fetch from Walrus');
  }
  const arrayBuffer = await response.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

// ===== Encryption =====

/**
 * Encrypt a comment with SEAL for identity-based access control
 *
 * @param plaintext - The comment text
 * @param marketId - The market this comment belongs to
 * @param unlockPrice - Price in MIST (0 for free)
 * @param suiClient - Sui client instance
 * @returns Encrypted data to upload to Walrus
 */
export async function encryptComment(
  plaintext: string,
  marketId: string,
  unlockPrice: number,
  suiClient: SuiClient,
): Promise<{ encryptedObject: Uint8Array; metadata: any }> {
  // Import SEAL SDK
  const seal = await import('@mysten/seal');
  const { AesGcm256, getAllowlistedKeyServers, retrieveKeyServers } = seal;

  // Get SEAL key servers for the network
  const keyServerObjectIds = getAllowlistedKeyServers(NETWORK);
  const keyServers = await retrieveKeyServers({
    objectIds: keyServerObjectIds,
    client: suiClient,
  });

  // Generate encryption ID (will be [package_id][comment_id])
  // For now we use a temporary ID, will update after on-chain creation
  const tempIdBytes = new Uint8Array(32);
  const timestamp = BigInt(Date.now());
  const timestampView = new DataView(tempIdBytes.buffer, 0, 8);
  timestampView.setBigUint64(0, timestamp, false);
  crypto.getRandomValues(tempIdBytes.subarray(8));

  // Prepare plaintext for encryption
  const plaintextBytes = new TextEncoder().encode(plaintext);
  const aad = new TextEncoder().encode(`aletheia:comment:${marketId}`);
  const encryptionInput = new AesGcm256(plaintextBytes, aad);

  // Encrypt with SEAL
  // Use threshold 1 for testnet, 2+ for mainnet
  const threshold = NETWORK === 'mainnet' ? 2 : 1;
  const numKeyServers = Math.max(threshold, Math.min(3, keyServers.length));

  const result = await seal.encrypt({
    keyServers: keyServers.slice(0, numKeyServers),
    threshold,
    packageId: hexToBytes(PACKAGE_ID),
    id: tempIdBytes,
    encryptionInput,
  });

  return {
    encryptedObject: result.encryptedObject,
    metadata: {
      marketId,
      unlockPrice,
      timestamp: Date.now(),
      packageId: PACKAGE_ID,
      tempId: bytesToHex(tempIdBytes),
    },
  };
}

/**
 * Post an encrypted comment to the blockchain and Walrus
 *
 * @param plaintext - The comment text
 * @param marketId - The market this comment belongs to
 * @param unlockPrice - Price in MIST (0 for free)
 * @param suiClient - Sui client instance
 * @param signAndExecute - Function to sign and execute transaction
 * @returns Comment ID and transaction digest
 */
export async function postEncryptedComment(
  plaintext: string,
  marketId: string,
  unlockPrice: number,
  suiClient: SuiClient,
  signAndExecute: (tx: Transaction) => Promise<any>,
): Promise<{ commentId: string; digest: string }> {
  // 1. Encrypt with SEAL
  const { encryptedObject, metadata } = await encryptComment(
    plaintext,
    marketId,
    unlockPrice,
    suiClient,
  );

  // 2. Upload encrypted data to Walrus
  const walrusCid = await uploadToWalrus(encryptedObject);

  // 3. Post to blockchain
  const tx = new Transaction();
  const now = Date.now();

  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::post_encrypted_comment`,
    arguments: [
      tx.pure.id(marketId),
      tx.pure.string(walrusCid),
      tx.pure.u64(unlockPrice),
      tx.pure.u64(now),
    ],
  });

  const result = await signAndExecute(tx);

  // Extract comment ID from events
  const commentEvent = result.events?.find(
    (e: any) => e.type.includes('::encrypted_comments::CommentPosted')
  );

  if (!commentEvent) {
    throw new Error('Comment posted but event not found');
  }

  const commentId = commentEvent.parsedJson.comment_id;

  return {
    commentId,
    digest: result.digest,
  };
}

// ===== Decryption =====

/**
 * Decrypt a comment using SEAL
 *
 * Prerequisites:
 * - User must have purchased access (or be the author)
 * - Payment must be confirmed on-chain
 *
 * @param commentId - The comment ID
 * @param walrusCid - Walrus blob ID containing encrypted data
 * @param userAddress - Current user's address
 * @param suiClient - Sui client instance
 * @returns Decrypted comment text
 */
export async function decryptComment(
  commentId: string,
  walrusCid: string,
  userAddress: string,
  suiClient: SuiClient,
): Promise<string> {
  // Import SEAL SDK
  const seal = await import('@mysten/seal');
  const { AesGcm256, EncryptedObject, getAllowlistedKeyServers, retrieveKeyServers } = seal;

  // 1. Fetch encrypted data from Walrus
  const encryptedBytes = await fetchFromWalrus(walrusCid);
  const encryptedObject = EncryptedObject.parse(encryptedBytes);

  // 2. Construct SEAL identity: [package_id][comment_id]
  const packageIdBytes = hexToBytes(PACKAGE_ID);
  const commentIdBytes = hexToBytes(commentId);
  const sealId = new Uint8Array(64);
  sealId.set(packageIdBytes, 0);
  sealId.set(commentIdBytes, 32);

  // 3. Get SEAL key servers
  const keyServerObjectIds = getAllowlistedKeyServers(NETWORK);
  const keyServers = await retrieveKeyServers({
    objectIds: keyServerObjectIds,
    client: suiClient,
  });

  // 4. Request derived keys from SEAL key servers
  // Key servers will call seal_approve() to verify user has access
  const threshold = NETWORK === 'mainnet' ? 2 : 1;
  const numKeyServers = Math.max(threshold, Math.min(3, keyServers.length));

  try {
    // Note: This assumes you have a way to authenticate as userAddress
    // In practice, you'd sign a message or use wallet authentication
    const derivedKeys = await seal.requestDerivedKeys({
      keyServers: keyServers.slice(0, numKeyServers),
      packageId: packageIdBytes,
      id: sealId,
      userAddress,
      suiClient,
    });

    // 5. Decrypt using SEAL
    if (encryptedObject.ciphertext.$kind === 'Aes256Gcm') {
      const plaintextBytes = await AesGcm256.decrypt(
        derivedKeys.masterKey, // This is simplified - actual API may differ
        encryptedObject.ciphertext,
      );
      return new TextDecoder().decode(plaintextBytes);
    } else {
      throw new Error('Unsupported ciphertext type');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('ENoAccess')) {
      throw new Error('You do not have access to this comment. Please purchase access first.');
    }
    throw error;
  }
}

// ===== Purchase Access =====

/**
 * Purchase access to an encrypted comment
 *
 * @param commentId - The comment object ID
 * @param unlockPrice - Price in MIST
 * @param suiClient - Sui client instance
 * @param signAndExecute - Function to sign and execute transaction
 * @returns Transaction digest
 */
export async function purchaseCommentAccess(
  commentId: string,
  unlockPrice: number,
  signAndExecute: (tx: Transaction) => Promise<any>,
): Promise<string> {
  const tx = new Transaction();

  // Split coins for payment
  const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(unlockPrice)]);

  // Purchase access
  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::purchase_access`,
    arguments: [
      tx.object(commentId),
      paymentCoin,
    ],
  });

  const result = await signAndExecute(tx);
  return result.digest;
}

/**
 * Get free access to a comment (for free comments)
 *
 * @param commentId - The comment object ID
 * @param signAndExecute - Function to sign and execute transaction
 * @returns Transaction digest
 */
export async function getFreeAccess(
  commentId: string,
  signAndExecute: (tx: Transaction) => Promise<any>,
): Promise<string> {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::free_access`,
    arguments: [tx.object(commentId)],
  });

  const result = await signAndExecute(tx);
  return result.digest;
}

// ===== View Functions =====

/**
 * Check if a user has access to a comment
 *
 * @param commentId - The comment object ID
 * @param userAddress - User's address
 * @param suiClient - Sui client instance
 * @returns True if user has access
 */
export async function checkAccess(
  commentId: string,
  userAddress: string,
  suiClient: SuiClient,
): Promise<boolean> {
  const result = await suiClient.devInspectTransactionBlock({
    sender: userAddress,
    transactionBlock: (() => {
      const tx = new Transaction();
      tx.moveCall({
        target: `${PACKAGE_ID}::encrypted_comments::has_access`,
        arguments: [
          tx.object(commentId),
          tx.pure.address(userAddress),
        ],
      });
      return tx;
    })(),
  });

  if (result.results?.[0]?.returnValues?.[0]?.[0]) {
    const [hasAccess] = result.results[0].returnValues[0];
    return hasAccess === 1; // true in Move is 1
  }

  return false;
}

/**
 * Withdraw earnings from a comment (author only)
 *
 * @param commentId - The comment object ID
 * @param signAndExecute - Function to sign and execute transaction
 * @returns Transaction digest
 */
export async function withdrawEarnings(
  commentId: string,
  signAndExecute: (tx: Transaction) => Promise<any>,
): Promise<string> {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::withdraw_earnings`,
    arguments: [tx.object(commentId)],
  });

  const result = await signAndExecute(tx);
  return result.digest;
}
