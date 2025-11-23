/**
 * SEAL-based Encrypted Comments
 *
 * Simple one-time fee model:
 * 1. Author encrypts comment with SEAL
 * 2. Users pay one-time fee to access
 * 3. SEAL key servers verify on-chain payment before allowing decryption
 */
import { fromHex } from "@mysten/bcs";
import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { getOrCreateSessionKey } from "./sessionKeyStorage";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID!;
const COMMENT_REGISTRY_ID = process.env.NEXT_PUBLIC_COMMENT_REGISTRY_ID!;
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
const NETWORK_URL =
  process.env.NEXT_PUBLIC_SUI_NETWORK_URL ||
  "https://fullnode.testnet.sui.io:443";

interface EncryptedCommentData {
  encryptedObject: Uint8Array; // SEAL encrypted data
  walrusCid: string; // Where encrypted data is stored
  packageId: string;
  commentId: string; // Will be known after posting on-chain
}

// ===== Helper Functions =====

export const SUI_CLIENT = new SuiClient({ url: NETWORK_URL });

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
 * Extract comment ID from transaction result
 * Looks for CommentPosted event or created EncryptedComment object
 */
function extractCommentId(result: any): string | null {
  // Try to find CommentPosted event
  if (result.events) {
    for (const event of result.events) {
      if (
        event.type?.includes("CommentPosted") ||
        event.type?.includes("encrypted_comments::CommentPosted")
      ) {
        const parsedJson = event.parsedJson as any;
        if (parsedJson?.comment_id) {
          return typeof parsedJson.comment_id === "string"
            ? parsedJson.comment_id
            : (parsedJson.comment_id as any)?.id ||
                String(parsedJson.comment_id);
        }
      }
    }
  }

  // Try to find created EncryptedComment object
  if (result.objectChanges) {
    for (const change of result.objectChanges) {
      if (
        change.type === "created" &&
        change.objectType?.includes("EncryptedComment")
      ) {
        return change.objectId;
      }
    }
  }

  // Try effects.created
  if (result.effects?.created) {
    for (const created of result.effects.created) {
      if (
        created.reference?.objectId &&
        typeof created.owner === "object" &&
        created.owner !== null &&
        "Shared" in created.owner
      ) {
        // Check if it's an EncryptedComment by looking at the transaction
        // For now, return the first shared object (likely the comment)
        return created.reference.objectId;
      }
    }
  }

  return null;
}

/**
 * Encrypt a comment with SEAL using the registry ID
 * This uses COMMENT_REGISTRY_ID as the encryption ID (exists before encryption)
 *
 * @param plaintext - The comment text
 * @param registryId - The comment registry ID (COMMENT_REGISTRY_ID)
 * @param marketId - The market this comment belongs to
 * @param suiClient - Sui client instance
 * @returns Encrypted data to upload to Walrus
 */
export async function encryptComment(
  plaintext: string,
  registryId: string,
  marketId: string,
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

    // Use the registry ID for encryption (registry exists before encryption)
    // Convert registryId to bytes for encryption
    const registryIdBytes = hexToBytes(registryId);
    if (registryIdBytes.length !== 32) {
      throw new Error(
        `Invalid registry ID length: ${registryIdBytes.length}, expected 32`
      );
    }

    // Prepare plaintext for encryption
    const plaintextBytes = new TextEncoder().encode(plaintext);
    const aad = new TextEncoder().encode(`aletheia:comment:${marketId}`);

    // Encrypt with SEAL using registryId
    // Use threshold 1 for testnet, 2+ for mainnet
    const threshold = NETWORK === "mainnet" ? 2 : 1;

    const result = await sealClient.encrypt({
      threshold,
      packageId: PACKAGE_ID,
      id: registryId, // Use registry ID (hex string) - exists before encryption
      data: plaintextBytes,
    });
    // const result = await sealClient.encrypt({
    //   threshold,
    //   packageId: PACKAGE_ID,
    //   id: registryId, // Use registry ID (hex string) - exists before encryption
    //   data: plaintextBytes,
    //   aad,
    // });

    return {
      encryptedObject: result.encryptedObject,
      metadata: {
        marketId,
        registryId,
        timestamp: Date.now(),
        packageId: PACKAGE_ID,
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
 * Post a comment with unencrypted, preview and premium content
 *
 * @param unencryptedContent - Always-visible unencrypted content (plaintext, supports markdown)
 * @param premiumContent - Optional paid content (encrypted if unlockPrice > 0)
 * @param marketId - The market this comment belongs to
 * @param unlockPrice - Price in MIST (0 for free comment)
 * @param suiClient - Sui client instance
 * @param signAndExecute - Function to sign and execute transaction
 * @param userAddress - User's address (for deterministic ID generation)
 * @returns Comment ID and transaction digest
 */
export async function postEncryptedComment(
  unencryptedContent: string,
  marketId: string,
  unlockPrice: number,
  suiClient: SuiClient,
  signAndExecute: (tx: Transaction) => Promise<any>,
  userAddress?: string,
  premiumContent?: string
): Promise<{ digest: string; commentId?: string }> {
  if (!COMMENT_REGISTRY_ID) {
    throw new Error(
      "COMMENT_REGISTRY_ID not configured. Please set NEXT_PUBLIC_COMMENT_REGISTRY_ID in environment variables."
    );
  }

  // Upload unencrypted content as plaintext (always visible)
  const unencryptedBytes = new TextEncoder().encode(unencryptedContent);
  const unencryptedCid = await uploadToWalrus(unencryptedBytes);

  // For backward compatibility, use unencrypted content as preview too
  const previewCid = unencryptedCid;

  // For premium content: upload placeholder if price is 0, or encrypted if price > 0
  let premiumCid: string;
  if (!premiumContent || unlockPrice === 0) {
    // No premium content or free comment - use empty string
    premiumCid = "";
  } else {
    // Paid premium content - upload plaintext first (will be replaced with encrypted version)
    const premiumBytes = new TextEncoder().encode(premiumContent);
    premiumCid = await uploadToWalrus(premiumBytes);
  }

  // Create comment on blockchain with unencrypted, preview and premium CIDs
  const tx = new Transaction();
  const now = Date.now();

  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::post_encrypted_comment`,
    arguments: [
      tx.object(COMMENT_REGISTRY_ID), // Registry object
      tx.pure.id(marketId),
      tx.pure.string(unencryptedCid), // unencrypted_walrus_cid
      tx.pure.string(previewCid), // preview_walrus_cid (for backward compatibility)
      tx.pure.string(premiumCid), // walrus_cid (premium content)
      tx.pure.u64(unlockPrice),
      tx.pure.u64(now),
    ],
  });

  const result = await signAndExecute(tx);

  if (!result.digest) {
    throw new Error("Transaction failed: no digest returned");
  }

  // Extract commentId from transaction result
  const commentId = extractCommentId(result);

  // For paid premium content: Encrypt with registry ID (exists before encryption) and update walrus_cid
  if (premiumContent && unlockPrice > 0 && commentId) {
    try {
      // Encrypt premium content with COMMENT_REGISTRY_ID (exists before encryption, like Lumora pattern)
      const { encryptedObject } = await encryptComment(
        premiumContent,
        COMMENT_REGISTRY_ID, // Use registry ID instead of comment ID
        marketId,
        suiClient
      );

      // Upload encrypted premium data (creates new CID)
      const encryptedCid = await uploadToWalrus(encryptedObject);

      // Update comment's walrus_cid with encrypted version
      const updateTx = new Transaction();
      updateTx.moveCall({
        target: `${PACKAGE_ID}::encrypted_comments::update_walrus_cid`,
        arguments: [
          updateTx.object(commentId),
          updateTx.pure.string(encryptedCid),
        ],
      });

      await signAndExecute(updateTx);
      console.log(
        "✅ Premium content encrypted with registry ID:",
        COMMENT_REGISTRY_ID
      );
      console.log("✅ Updated walrus_cid to encrypted version");
    } catch (error) {
      console.error("Error encrypting/updating premium content:", error);
      // Continue anyway - comment is created with preview, just premium not encrypted
      throw new Error(
        `Comment created but premium encryption failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  return {
    digest: result.digest,
    commentId: commentId || undefined,
  };
}

function sealApproveTx(
  conversationIdBytes: number[],
  conversationId: string,
  tx = new Transaction()
): Transaction {
  tx.moveCall({
    package: PACKAGE_ID,
    module: "encrypted_comments",
    function: "seal_approve",
    arguments: [
      tx.pure.vector("u8", conversationIdBytes),
      tx.object(conversationId),
    ],
  });

  return tx;
}
export async function getTransactionBytes(
  conversationId: string,
  network: "testnet" | "mainnet" = "testnet"
): Promise<Uint8Array> {
  try {
    const tx = new Transaction();
    const conversationIdBytes = Array.from(
      fromHex(conversationId.replace("0x", ""))
    );
    sealApproveTx(conversationIdBytes, conversationId, tx);
    const result = await tx.build({
      client: SUI_CLIENT,
      onlyTransactionKind: true,
    });
    return result;
  } catch (error) {
    throw new Error(`Failed to create transaction bytes: ${error}`);
  }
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

  if (!COMMENT_REGISTRY_ID) {
    throw new Error(
      "COMMENT_REGISTRY_ID not configured. Please set NEXT_PUBLIC_COMMENT_REGISTRY_ID in environment variables."
    );
  }

  // 3. Prepare IDs for seal_approve transaction
  const packageIdBytes = hexToBytes(PACKAGE_ID);
  if (!packageIdBytes || packageIdBytes.length !== 32) {
    throw new Error("Invalid package ID");
  }

  // Use COMMENT_REGISTRY_ID for encryption/decryption (exists before encryption, like Lumora pattern)
  // The comment was encrypted with COMMENT_REGISTRY_ID, so we use it for seal_approve
  const registryIdBytes = hexToBytes(COMMENT_REGISTRY_ID);
  if (registryIdBytes.length !== 32) {
    throw new Error(
      `Invalid registry ID length: ${registryIdBytes.length}, expected 32`
    );
  }

  try {
    // 4. Get or create SessionKey for authentication (cached to avoid repeated signing)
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
    // Use COMMENT_REGISTRY_ID (which was used for encryption) and registry for access verification
    const { Transaction } = await import("@mysten/sui/transactions");
    const tx = new Transaction();

    // Call seal_approve() - use COMMENT_REGISTRY_ID (which matches what was used during encryption)
    // The id parameter format: [32 bytes package ID][32 bytes registry ID] = 64 bytes total
    const fullSealId = new Uint8Array(64);
    fullSealId.set(packageIdBytes, 0);
    fullSealId.set(registryIdBytes, 32);
    const fullSealIdArray = Array.from(fullSealId);

    tx.moveCall({
      target: `${PACKAGE_ID}::encrypted_comments::seal_approve`,
      arguments: [
        tx.pure.vector("u8", fullSealIdArray),
        tx.object(COMMENT_REGISTRY_ID), // Registry object
        tx.pure.id(commentId), // Comment ID for registry lookup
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
      console.log("Comment ID:", commentId);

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
      if (errorMsg.includes("ID mismatch") || errorMsg.includes("id")) {
        throw new Error(
          `ID mismatch error: The comment was encrypted with registry ID "${COMMENT_REGISTRY_ID}" but there may be a mismatch. Please ensure the comment was encrypted with the correct registry ID.`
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
  if (!COMMENT_REGISTRY_ID) {
    throw new Error(
      "COMMENT_REGISTRY_ID not configured. Please set NEXT_PUBLIC_COMMENT_REGISTRY_ID in environment variables."
    );
  }

  // Validate and convert unlockPrice to integer
  const priceMist = Math.floor(Number(unlockPrice));
  if (!priceMist || priceMist <= 0) {
    throw new Error(
      `Invalid unlock price: ${unlockPrice}. Must be a positive integer in MIST.`
    );
  }

  // Validate commentId format
  if (
    !commentId ||
    typeof commentId !== "string" ||
    !commentId.startsWith("0x")
  ) {
    throw new Error(
      `Invalid comment ID: ${commentId}. Must be a valid Sui object ID.`
    );
  }

  console.log("Purchase access:", {
    commentId,
    priceMist,
    registryId: COMMENT_REGISTRY_ID,
  });

  const tx = new Transaction();

  // Split coins for payment - priceMist is already in MIST
  const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(priceMist)]);

  // Set gas budget to prevent automatic budget calculation issues
  tx.setGasBudget(20_000_000); // 0.02 SUI

  // Purchase access (updates both comment and registry)
  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::purchase_access`,
    arguments: [
      tx.object(COMMENT_REGISTRY_ID), // Registry object
      tx.object(commentId), // Comment object
      paymentCoin,
    ],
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
  if (!COMMENT_REGISTRY_ID) {
    throw new Error(
      "COMMENT_REGISTRY_ID not configured. Please set NEXT_PUBLIC_COMMENT_REGISTRY_ID in environment variables."
    );
  }

  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::free_access`,
    arguments: [
      tx.object(COMMENT_REGISTRY_ID), // Registry object
      tx.object(commentId), // Comment object
    ],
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
