/**
 * SEAL-based Encrypted Comments
 *
 * Simple one-time fee model:
 * 1. Author encrypts comment with SEAL
 * 2. Users pay one-time fee to access
 * 3. SEAL key servers verify on-chain payment before allowing decryption
 */

import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { getOrCreateSessionKey } from "./sessionKeyStorage";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID!;
const WALRUS_PUBLISHER =
  process.env.NEXT_PUBLIC_WALRUS_PUBLISHER_URL ||
  process.env.NEXT_PUBLIC_WALRUS_PUBLISHER ||
  "https://publisher.walrus-testnet.walrus.space";
const WALRUS_AGGREGATOR =
  process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR_URL ||
  process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR ||
  "https://aggregator.walrus-testnet.walrus.space";
const NETWORK = (process.env.NEXT_PUBLIC_SUI_NETWORK || "testnet") as
  | "testnet"
  | "mainnet";

interface EncryptedCommentData {
  encryptedObject: Uint8Array; // SEAL encrypted data
  walrusCid: string; // Where encrypted data is stored
  packageId: string;
  commentId: string; // Will be known after posting on-chain
}

// ===== Helper Functions =====

function hexToBytes(hex: string): Uint8Array {
  if (hex.startsWith("0x")) hex = hex.slice(2);
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return (
    "0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

async function uploadToWalrus(data: Uint8Array): Promise<string> {
  // Convert Uint8Array to a new ArrayBuffer for Blob creation
  // Create a new ArrayBuffer to avoid SharedArrayBuffer issues
  const arrayBuffer = new ArrayBuffer(data.length);
  const view = new Uint8Array(arrayBuffer);
  view.set(data);
  const blob = new Blob([arrayBuffer], { type: "application/octet-stream" });

  // Use the correct Walrus endpoint: /v1/blobs with epochs parameter
  const epochs = 5; // Default epochs for storage duration
  const response = await fetch(
    `${WALRUS_PUBLISHER}/v1/blobs?epochs=${epochs}`,
    {
      method: "PUT",
      body: blob,
      headers: {
        "Content-Type": "application/octet-stream",
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(
      `Failed to upload to Walrus: ${response.status} ${errorText}`
    );
  }

  const result = await response.json();
  const blobId =
    result.newlyCreated?.blobObject?.blobId ||
    result.alreadyCertified?.blobId ||
    result.blobId;

  if (!blobId) {
    throw new Error("Unexpected Walrus response: no blob ID returned");
  }

  return blobId;
}

async function fetchFromWalrus(blobId: string): Promise<Uint8Array> {
  // Use the correct Walrus aggregator endpoint: /v1/blobs/<blob-id>
  const response = await fetch(`${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`);
  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(
      `Failed to fetch from Walrus: ${response.status} ${errorText}`
    );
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
  suiClient: SuiClient
): Promise<{ encryptedObject: Uint8Array; metadata: any }> {
  // Import SEAL SDK
  try {
    const seal = await import("@mysten/seal");
    const { SealClient } = seal;

    // Initialize SealClient with key server object IDs
    const serverObjectIds = [
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    ];

    const sealClient = new SealClient({
      suiClient,
      serverConfigs: serverObjectIds.map((id) => ({
        objectId: id,
        weight: 1,
      })),
      verifyKeyServers: false,
    });

    // NOTE: We cannot encrypt with the comment ID because the comment doesn't exist yet.
    // This is a limitation - we'll need to either:
    // 1. Create comment first, then encrypt (requires flow change)
    // 2. Use deterministic ID based on predictable values
    // 3. Store encryption ID on-chain and use it in seal_approve
    // For now, using temp ID - this will cause decryption to fail unless we fix the flow
    // Generate a temporary ID (32 bytes) - we'll use this for encryption
    const tempIdBytes = new Uint8Array(32);
    const timestamp = BigInt(Date.now());
    const timestampView = new DataView(tempIdBytes.buffer, 0, 8);
    timestampView.setBigUint64(0, timestamp, false);
    crypto.getRandomValues(tempIdBytes.subarray(8));

    // Convert tempIdBytes to hex string for use as ID
    const tempId = bytesToHex(tempIdBytes);

    // Prepare plaintext for encryption
    const plaintextBytes = new TextEncoder().encode(plaintext);
    const aad = new TextEncoder().encode(`aletheia:comment:${marketId}`);

    // Encrypt with SEAL
    // Use threshold 1 for testnet, 2+ for mainnet
    const threshold = NETWORK === "mainnet" ? 2 : 1;

    const result = await sealClient.encrypt({
      threshold,
      packageId: PACKAGE_ID,
      id: tempId, // Use hex string as ID
      data: plaintextBytes,
      aad,
    });

    return {
      encryptedObject: result.encryptedObject,
      metadata: {
        marketId,
        unlockPrice,
        timestamp: Date.now(),
        packageId: PACKAGE_ID,
        tempId,
      },
    };
  } catch (error) {
    console.error("Error encrypting comment:", error);
    throw new Error(
      `Failed to encrypt comment: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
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
  signAndExecute: (tx: Transaction) => Promise<any>
): Promise<{ digest: string }> {
  let walrusCid: string;

  // Only encrypt if this is a paid comment (unlockPrice > 0)
  if (unlockPrice > 0) {
    // 1. Encrypt with SEAL for paid comments
    const { encryptedObject } = await encryptComment(
      plaintext,
      marketId,
      unlockPrice,
      suiClient
    );

    // 2. Upload encrypted data to Walrus
    walrusCid = await uploadToWalrus(encryptedObject);
  } else {
    // For free comments, just upload plaintext to Walrus
    // Convert string to Uint8Array for uploadToWalrus
    const plaintextBytes = new TextEncoder().encode(plaintext);
    walrusCid = await uploadToWalrus(plaintextBytes);
  }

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

  if (!result.digest) {
    throw new Error("Transaction failed: no digest returned");
  }

  return {
    digest: result.digest,
  };
}

// ===== Decryption =====

/**
 * Decrypt a comment using SEAL (for paid comments) or fetch plaintext (for free comments)
 *
 * Prerequisites for paid comments:
 * - User must have purchased access (or be the author)
 * - Payment must be confirmed on-chain
 *
 * @param commentId - The comment ID
 * @param walrusCid - Walrus blob ID containing data (encrypted or plaintext)
 * @param userAddress - Current user's address
 * @param suiClient - Sui client instance
 * @param unlockPrice - Price in MIST (0 = free, plaintext comment)
 * @param signPersonalMessage - Function to sign a personal message with the user's wallet
 * @returns Decrypted comment text
 */
export async function decryptComment(
  commentId: string,
  walrusCid: string,
  userAddress: string,
  suiClient: SuiClient,
  unlockPrice: number = 0,
  signPersonalMessage?: (message: Uint8Array) => Promise<string>
): Promise<string> {
  // For free comments (unlockPrice = 0), just fetch plaintext from Walrus
  if (unlockPrice === 0) {
    const plaintextBytes = await fetchFromWalrus(walrusCid);
    return new TextDecoder().decode(plaintextBytes);
  }

  // For paid comments, decrypt using SEAL
  // Import SEAL SDK
  const seal = await import("@mysten/seal");
  const { SealClient, SessionKey } = seal;

  // 1. Fetch encrypted data from Walrus
  let encryptedBytes: Uint8Array;
  try {
    encryptedBytes = await fetchFromWalrus(walrusCid);
    if (!encryptedBytes || encryptedBytes.length === 0) {
      throw new Error(
        "Failed to fetch encrypted data from Walrus: data is empty"
      );
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to fetch encrypted data from Walrus: ${errorMsg}`);
  }

  // 2. Skip access check - SEAL key servers will verify on-chain via seal_approve()
  // This avoids issues with devInspectTransactionBlock and lets SEAL handle verification
  // The seal_approve() function will check if user is author or in purchasers list
  // If access is denied, SEAL will reject the request with a clear error message

  // 3. Prepare IDs for seal_approve transaction
  const packageIdBytes = hexToBytes(PACKAGE_ID);
  if (!packageIdBytes || packageIdBytes.length !== 32) {
    throw new Error("Invalid package ID");
  }

  const commentIdBytes = hexToBytes(commentId);
  if (!commentIdBytes || commentIdBytes.length !== 32) {
    throw new Error("Invalid comment ID");
  }

  try {
    // 4. Parse encrypted object FIRST to get the encryption ID
    // The encrypted object contains the ID that was used during encryption
    // We need to use this ID for seal_approve() to match what was used during encryption
    const { EncryptedObject } = seal;
    let encryptedObj: any;
    let encryptionId: string;
    let encryptionIdBytes: Uint8Array;

    try {
      encryptedObj = EncryptedObject.parse(encryptedBytes);
      encryptionId = encryptedObj.id;
      console.log("Encryption ID from encrypted object:", encryptionId);
      console.log("Comment ID:", commentId);

      // Convert encryption ID to bytes using the same method as Lumora
      // Use fromHex from @mysten/bcs for proper conversion
      const { fromHex } = await import("@mysten/bcs");
      if (typeof encryptionId === "string") {
        // Remove 0x prefix if present, then convert to bytes
        const cleanId = encryptionId.startsWith("0x")
          ? encryptionId.slice(2)
          : encryptionId;
        // Pad to 64 hex chars (32 bytes) if needed
        const paddedId = cleanId.padStart(64, "0");
        encryptionIdBytes = fromHex(paddedId);
      } else {
        encryptionIdBytes = new Uint8Array(encryptionId);
      }

      if (encryptionIdBytes.length !== 32) {
        throw new Error(
          `Invalid encryption ID length: ${encryptionIdBytes.length}, expected 32`
        );
      }

      // Check if IDs match
      if (
        encryptionId !== commentId &&
        !encryptionId.includes(commentId.replace("0x", "")) &&
        !commentId.includes(encryptionId.replace("0x", ""))
      ) {
        console.warn(
          "ID mismatch detected! Encryption ID:",
          encryptionId,
          "Comment ID:",
          commentId
        );
        console.warn(
          "Using encryption ID for seal_approve() to match what was used during encryption."
        );
        console.warn(
          "NOTE: This may fail if the Move contract enforces comment ID matching."
        );
      }
    } catch (error) {
      console.error("Error parsing encrypted object:", error);
      // Fallback to comment ID if parsing fails
      encryptionId = commentId;
      encryptionIdBytes = commentIdBytes;
      console.warn("Falling back to comment ID for seal_approve()");
    }

    // 5. Get or create SessionKey for authentication (cached to avoid repeated signing)
    if (!signPersonalMessage) {
      throw new Error(
        "Personal message signing is required for SEAL decryption. Please provide a signPersonalMessage function."
      );
    }

    // Use cached session key if available, otherwise create new one (will prompt for signature)
    let sessionKey: any;
    try {
      console.log("Creating/getting session key...");
      sessionKey = await getOrCreateSessionKey(
        userAddress,
        PACKAGE_ID,
        30, // 30 minute TTL (maximum allowed)
        suiClient,
        signPersonalMessage
      );
      if (!sessionKey) {
        throw new Error(
          "Failed to create session key: returned null/undefined"
        );
      }
      console.log("Session key created/retrieved successfully");
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error || "undefined");
      console.error("Error in getOrCreateSessionKey:", error);
      throw new Error(`Failed to create/get session key: ${errorMsg}`);
    }

    // 6. Create a transaction that calls seal_approve() for key server verification
    // IMPORTANT: Use the encryption ID (not comment ID) for the seal_approve() call
    // to match what was used during encryption. The key servers need this ID to derive keys.
    // However, the Move contract may still verify access using the comment object.
    const { Transaction } = await import("@mysten/sui/transactions");
    const tx = new Transaction();

    // Call seal_approve() - use encryption ID to match what was used during encryption
    // The id parameter format: [32 bytes package ID][32 bytes encryption ID]
    // Convert to number array like Lumora does
    const fullSealId = new Uint8Array(64);
    fullSealId.set(packageIdBytes, 0);
    fullSealId.set(encryptionIdBytes, 32);
    const fullSealIdArray = Array.from(fullSealId);

    tx.moveCall({
      target: `${PACKAGE_ID}::encrypted_comments::seal_approve`,
      arguments: [
        tx.pure.vector("u8", fullSealIdArray),
        tx.object(commentId), // Still pass comment object for access verification
      ],
    });

    // Build transaction bytes (only transaction kind, not full transaction)
    let txBytes: Uint8Array;
    try {
      console.log("Building transaction bytes...");
      txBytes = await tx.build({
        client: suiClient,
        onlyTransactionKind: true,
      });
      if (!txBytes || txBytes.length === 0) {
        throw new Error("Transaction bytes are empty");
      }
      console.log(
        "Transaction bytes built successfully, length:",
        txBytes.length
      );
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error || "undefined");
      console.error("Error building transaction:", error);
      throw new Error(`Failed to build transaction: ${errorMsg}`);
    }

    // 6. Initialize SealClient with key server object IDs
    const serverObjectIds = [
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    ];

    let sealClient: any;
    try {
      console.log("Creating SealClient...");
      sealClient = new SealClient({
        suiClient,
        serverConfigs: serverObjectIds.map((id) => ({
          objectId: id,
          weight: 1,
        })),
        verifyKeyServers: false,
      });
      console.log("SealClient created successfully");
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error || "undefined");
      console.error("Error creating SealClient:", error);
      throw new Error(`Failed to create SealClient: ${errorMsg}`);
    }

    // 7. Decrypt using SealClient
    let plaintextBytes: Uint8Array;
    try {
      console.log("Calling sealClient.decrypt...");
      console.log("Encrypted bytes length:", encryptedBytes.length);
      console.log("Session key:", sessionKey ? "present" : "missing");
      console.log("Tx bytes length:", txBytes.length);
      console.log("Encryption ID:", encryptionId);

      plaintextBytes = await sealClient.decrypt({
        data: encryptedBytes,
        sessionKey,
        txBytes,
      });

      if (!plaintextBytes || plaintextBytes.length === 0) {
        throw new Error("Decryption returned empty result");
      }
      console.log(
        "Decryption successful, plaintext length:",
        plaintextBytes.length
      );
    } catch (error) {
      // Enhanced error logging
      console.error("SealClient.decrypt error details:", {
        error,
        errorType: typeof error,
        errorString: String(error),
        errorConstructor: error?.constructor?.name,
        errorKeys: error && typeof error === "object" ? Object.keys(error) : [],
        errorMessage: error instanceof Error ? error.message : undefined,
        errorStack: error instanceof Error ? error.stack : undefined,
        errorToString: error?.toString?.(),
        errorValueOf: error?.valueOf?.(),
      });

      // Try to extract error message from various sources
      let errorMsg = "undefined";
      if (error instanceof Error) {
        errorMsg = error.message || error.toString() || "Unknown error";
      } else if (typeof error === "string") {
        errorMsg = error;
      } else if (error && typeof error === "object") {
        // Try to get message from nested properties
        errorMsg =
          (error as any).message ||
          (error as any).error?.message ||
          (error as any).reason ||
          (error as any).toString?.() ||
          JSON.stringify(error) ||
          "Unknown error";
      } else if (error !== null && error !== undefined) {
        errorMsg = String(error);
      }

      // Check for specific error patterns
      if (
        errorMsg.includes("ID mismatch") ||
        errorMsg.includes("id") ||
        (encryptionId && encryptionId !== commentId)
      ) {
        throw new Error(
          `ID mismatch error: The comment was encrypted with ID "${encryptionId}" but the comment ID is "${commentId}". This is a known issue - the comment needs to be re-encrypted with the correct comment ID.`
        );
      }

      throw new Error(`SealClient decryption failed: ${errorMsg}`);
    }

    return new TextDecoder().decode(plaintextBytes);
  } catch (error) {
    // Log the full error for debugging
    console.error("SEAL decryption error:", error);
    console.error("Error type:", typeof error);
    console.error("Error constructor:", error?.constructor?.name);
    if (error && typeof error === "object") {
      console.error("Error keys:", Object.keys(error));
      console.error("Error stringified:", JSON.stringify(error, null, 2));
    }

    // Extract error message with better handling
    let errorMessage = "Unknown error";
    if (error instanceof Error) {
      errorMessage = error.message || error.toString() || "Unknown error";
    } else if (typeof error === "string") {
      errorMessage = error;
    } else if (error && typeof error === "object") {
      // Try multiple possible error message properties
      errorMessage =
        (error as any).message ||
        (error as any).error ||
        (error as any).reason ||
        (error as any).toString?.() ||
        JSON.stringify(error) ||
        "Unknown error";
    } else if (error !== null && error !== undefined) {
      errorMessage = String(error);
    }

    // If errorMessage is still empty or "undefined", provide a default
    if (
      !errorMessage ||
      errorMessage === "undefined" ||
      errorMessage.trim() === ""
    ) {
      errorMessage =
        "Decryption failed. Please check your access and try again.";
    }

    // Check for format incompatibility (old SDK format)
    if (
      errorMessage.includes("Unknown value") &&
      errorMessage.includes("enum Ciphertext")
    ) {
      throw new Error(
        "This comment was encrypted with an older version of the encryption system and cannot be decrypted with the current version. Please contact the comment author to re-encrypt the comment."
      );
    }

    // Check for access-related errors
    if (
      errorMessage.includes("ENoAccess") ||
      errorMessage.includes("access") ||
      errorMessage.includes("decryption_keys") ||
      errorMessage.includes("Cannot read properties of undefined") ||
      errorMessage.includes("access denied") ||
      errorMessage.includes("unauthorized")
    ) {
      throw new Error(
        "You do not have access to this comment. The key server rejected your request. Please ensure you have purchased access and try again."
      );
    }

    // Check for network/key server errors
    if (
      errorMessage.includes("fetch") ||
      errorMessage.includes("network") ||
      errorMessage.includes("timeout") ||
      errorMessage.includes("key server")
    ) {
      throw new Error(
        `Failed to decrypt comment: Network error communicating with key servers. Please try again. (${errorMessage})`
      );
    }

    // Return the actual error message
    throw new Error(`Failed to decrypt comment: ${errorMessage}`);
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
  signAndExecute: (tx: Transaction) => Promise<any>
): Promise<string> {
  const tx = new Transaction();

  // Split coins for payment - unlockPrice is already in MIST
  const [paymentCoin] = tx.splitCoins(tx.gas, [unlockPrice]);

  // Purchase access
  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::purchase_access`,
    arguments: [tx.object(commentId), paymentCoin],
  });

  const result = await signAndExecute(tx);

  if (!result || !result.digest) {
    throw new Error("Transaction failed: no digest returned");
  }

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
  signAndExecute: (tx: Transaction) => Promise<any>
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
  suiClient: SuiClient
): Promise<boolean> {
  const result = await suiClient.devInspectTransactionBlock({
    sender: userAddress,
    transactionBlock: (() => {
      const tx = new Transaction();
      tx.moveCall({
        target: `${PACKAGE_ID}::encrypted_comments::has_access`,
        arguments: [tx.object(commentId), tx.pure.address(userAddress)],
      });
      return tx;
    })(),
  });

  if (result.results?.[0]?.returnValues?.[0]) {
    // returnValues is an array of [bytes, type] tuples
    // For a boolean, bytes will be [1] for true or [0] for false
    const [bytes] = result.results[0].returnValues[0];
    if (Array.isArray(bytes) && bytes.length > 0) {
      return bytes[0] === 1; // true in Move is 1
    }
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
  signAndExecute: (tx: Transaction) => Promise<any>
): Promise<string> {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::withdraw_earnings`,
    arguments: [tx.object(commentId)],
  });

  const result = await signAndExecute(tx);
  return result.digest;
}
