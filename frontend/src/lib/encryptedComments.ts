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
  console.log("📥 Fetching from Walrus, blob ID:", blobId);

  // Use the correct Walrus aggregator endpoint: /v1/blobs/<blob-id>
  const url = `${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`;
  console.log("   URL:", url);

  const response = await fetch(url);
  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    console.error("❌ Failed to fetch from Walrus:");
    console.error("   Status:", response.status);
    console.error("   Error:", errorText);
    throw new Error(
      `Failed to fetch from Walrus: ${response.status} ${errorText}`
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);

  console.log("✅ Successfully fetched from Walrus");
  console.log("   Data length:", data.length, "bytes");
  console.log("   Data (first 20 bytes):", Array.from(data.slice(0, 20)));
  console.log("   Data (last 20 bytes):", Array.from(data.slice(-20)));

  return data;
}

// ===== Encryption =====

/**
 * Extract comment ID from transaction result
 * Looks for CommentPosted event or created EncryptedComment object
 * If events aren't in the result, fetches the transaction block separately
 */
async function extractCommentId(
  result: any,
  suiClient?: SuiClient,
  digest?: string
): Promise<string | null> {
  console.log("🔍 Extracting comment ID from transaction result...");
  console.log("   Result keys:", Object.keys(result || {}));
  console.log("   Has events:", !!result?.events);
  console.log("   Has objectChanges:", !!result?.objectChanges);
  console.log("   Has effects:", !!result?.effects);
  console.log("   Digest:", result?.digest || digest);

  // Try to find CommentPosted event
  if (result.events && Array.isArray(result.events)) {
    console.log(`   Found ${result.events.length} event(s) in result`);
    for (const event of result.events) {
      console.log("   Event type:", event.type);
      if (
        event.type?.includes("CommentPosted") ||
        event.type?.includes("encrypted_comments::CommentPosted")
      ) {
        console.log("   ✅ Found CommentPosted event!");
        const parsedJson = event.parsedJson as any;
        console.log("   Event parsedJson:", parsedJson);
        if (parsedJson?.comment_id) {
          const commentId =
            typeof parsedJson.comment_id === "string"
              ? parsedJson.comment_id
              : (parsedJson.comment_id as any)?.id ||
                String(parsedJson.comment_id);
          console.log("   ✅ Extracted comment ID from event:", commentId);
          return commentId;
        }
      }
    }
  } else {
    console.log("   ⚠️ No events found in result");
  }

  // Try to find created EncryptedComment object in result (check BEFORE fetching)
  if (result.objectChanges && Array.isArray(result.objectChanges)) {
    console.log(
      `   Found ${result.objectChanges.length} object change(s) in result`
    );
    for (const change of result.objectChanges) {
      console.log(
        "   Object change type:",
        change.type,
        "objectType:",
        change.objectType
      );
      if (
        change.type === "created" &&
        change.objectType?.includes("EncryptedComment")
      ) {
        console.log(
          "   ✅ Found created EncryptedComment in objectChanges:",
          change.objectId
        );
        return change.objectId;
      }
    }
  }

  // Try effects.created in result (check BEFORE fetching)
  if (result.effects?.created && Array.isArray(result.effects.created)) {
    console.log(
      `   Found ${result.effects.created.length} created object(s) in effects`
    );
    for (const created of result.effects.created) {
      if (
        created.reference?.objectId &&
        typeof created.owner === "object" &&
        created.owner !== null &&
        "Shared" in created.owner
      ) {
        console.log(
          "   ✅ Found shared object in effects.created:",
          created.reference.objectId
        );
        // For now, return the first shared object (likely the comment)
        // This is a reasonable fallback since we just created the comment
        return created.reference.objectId;
      }
    }
  }

  // Only fetch transaction block if we couldn't find it in the result
  // and we have a digest and client
  if (digest && suiClient) {
    console.log(
      "   🔄 Could not find comment ID in result, fetching transaction block..."
    );
    console.log("   ⏳ Waiting a bit for transaction to be indexed...");

    // Wait a bit for the transaction to be indexed
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Retry fetching with exponential backoff
    const maxRetries = 3;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 3000);
          console.log(
            `   ⏳ Retry ${attempt + 1}/${maxRetries} after ${delay}ms...`
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
        }

        const txBlock = await suiClient.getTransactionBlock({
          digest,
          options: {
            showEvents: true,
            showEffects: true,
            showObjectChanges: true,
          },
        });

        console.log("   ✅ Fetched transaction block");
        console.log(
          "   Transaction block events:",
          txBlock.events?.length || 0
        );
        console.log(
          "   Transaction block objectChanges:",
          txBlock.objectChanges?.length || 0
        );

        // Try events from fetched transaction block
        if (txBlock.events && Array.isArray(txBlock.events)) {
          for (const event of txBlock.events) {
            if (
              event.type?.includes("CommentPosted") ||
              event.type?.includes("encrypted_comments::CommentPosted")
            ) {
              console.log(
                "   ✅ Found CommentPosted event in fetched transaction!"
              );
              const parsedJson = event.parsedJson as any;
              if (parsedJson?.comment_id) {
                const commentId =
                  typeof parsedJson.comment_id === "string"
                    ? parsedJson.comment_id
                    : (parsedJson.comment_id as any)?.id ||
                      String(parsedJson.comment_id);
                console.log(
                  "   ✅ Extracted comment ID from fetched event:",
                  commentId
                );
                return commentId;
              }
            }
          }
        }

        // Try objectChanges from fetched transaction block
        if (txBlock.objectChanges && Array.isArray(txBlock.objectChanges)) {
          console.log("   Checking objectChanges from fetched transaction...");
          for (const change of txBlock.objectChanges) {
            if (
              change.type === "created" &&
              change.objectType?.includes("EncryptedComment")
            ) {
              console.log(
                "   ✅ Found created EncryptedComment in objectChanges:",
                change.objectId
              );
              return change.objectId;
            }
          }
        }

        // If we got here, the transaction was fetched but no comment ID found
        console.log("   ⚠️ Transaction block fetched but no comment ID found");
        break;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(
          `   ❌ Error fetching transaction block (attempt ${attempt + 1}):`,
          lastError.message
        );

        // If it's a "not found" error, retry
        if (
          lastError.message.includes("Could not find") ||
          lastError.message.includes("not found")
        ) {
          continue;
        }
        // For other errors, don't retry
        break;
      }
    }

    if (lastError) {
      console.error(
        "   ❌ Failed to fetch transaction block after retries:",
        lastError.message
      );
    }
  }

  console.log("   ❌ Could not extract comment ID from transaction result");
  return null;
}

/**
 * Encrypt a comment with SEAL using the comment's unique ID
 * This uses the comment's own ID as the encryption ID (like Lumora uses conversation ID)
 *
 * @param plaintext - The comment text
 * @param commentId - The unique comment object ID (exists after comment creation)
 * @param marketId - The market this comment belongs to
 * @param suiClient - Sui client instance
 * @returns Encrypted data to upload to Walrus
 */
export async function encryptComment(
  plaintext: string,
  commentId: string,
  marketId: string,
  suiClient: SuiClient
): Promise<{ encryptedObject: Uint8Array; metadata: any }> {
  console.log("🔐🔐🔐 ===== ENCRYPT COMMENT START ===== 🔐🔐🔐");
  console.log("📝 Plaintext to encrypt:", plaintext);
  console.log("📝 Plaintext length:", plaintext.length, "chars");
  console.log("🆔 Comment ID:", commentId);
  console.log("🏪 Market ID:", marketId);
  console.log("📦 Package ID:", PACKAGE_ID);

  // Import SEAL SDK
  try {
    const seal = await import("@mysten/seal");
    const { SealClient } = seal;
    console.log("✅ SEAL SDK imported");

    // Initialize SealClient with key server object IDs
    const serverObjectIds = [
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    ];
    console.log("🖥️ Key server IDs:", serverObjectIds);

    const sealClient = new SealClient({
      suiClient: suiClient as any,
      serverConfigs: serverObjectIds.map((id) => ({
        objectId: id,
        weight: 1,
      })),
      verifyKeyServers: false,
    });
    console.log("✅ SealClient created");

    // Use JUST the comment ID for encryption (like Lumora uses conversation ID)
    // Each comment gets its own unique encryption ID
    const commentIdBytes = hexToBytes(commentId);
    console.log("🔢 Comment ID bytes length:", commentIdBytes.length);
    console.log(
      "🔢 Comment ID bytes (first 8):",
      Array.from(commentIdBytes.slice(0, 8))
    );

    if (commentIdBytes.length !== 32) {
      throw new Error(
        `Invalid comment ID length: ${commentIdBytes.length}, expected 32`
      );
    }

    // Prepare plaintext for encryption
    const plaintextBytes = new TextEncoder().encode(plaintext);
    console.log("📄 Plaintext bytes length:", plaintextBytes.length);
    console.log(
      "📄 Plaintext bytes (first 20):",
      Array.from(plaintextBytes.slice(0, 20))
    );

    // Encrypt with SEAL using the comment's unique ID (32 bytes)
    // Use threshold 1 for testnet, 2+ for mainnet
    const threshold = NETWORK === "mainnet" ? 2 : 1;
    console.log("🎯 Encryption threshold:", threshold);
    console.log("🌐 Network:", NETWORK);

    console.log("🔐 ENCRYPTION PARAMETERS:");
    console.log("   - threshold:", threshold);
    console.log("   - packageId:", PACKAGE_ID);
    console.log("   - id (type):", typeof commentId);
    console.log("   - id (value):", commentId);
    console.log("   - data length:", plaintextBytes.length);

    console.log("⏳ Calling sealClient.encrypt()...");
    const result = await sealClient.encrypt({
      threshold,
      packageId: PACKAGE_ID,
      id: commentId, // Use the comment's unique ID - matches Lumora pattern
      data: plaintextBytes,
    });
    console.log("✅ Encryption completed successfully!");

    console.log("📦 ENCRYPTION RESULT:");
    console.log(
      "   - encryptedObject type:",
      result.encryptedObject.constructor.name
    );
    console.log(
      "   - encryptedObject length:",
      result.encryptedObject.length,
      "bytes"
    );
    console.log(
      "   - encryptedObject (first 20 bytes):",
      Array.from(result.encryptedObject.slice(0, 20))
    );
    console.log(
      "   - encryptedObject (last 20 bytes):",
      Array.from(result.encryptedObject.slice(-20))
    );

    const metadata = {
      marketId,
      commentId,
      timestamp: Date.now(),
      packageId: PACKAGE_ID,
    };

    console.log("📋 Metadata:", metadata);
    console.log("🔐🔐🔐 ===== ENCRYPT COMMENT END ===== 🔐🔐🔐\n");

    return {
      encryptedObject: result.encryptedObject,
      metadata,
    };
  } catch (error) {
    console.error("❌❌❌ ENCRYPTION ERROR:", error);
    console.error("Error type:", typeof error);
    console.error("Error constructor:", error?.constructor?.name);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Error stack:", error.stack);
    }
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
  console.log("📝📝📝 ===== POST ENCRYPTED COMMENT START ===== 📝📝📝");
  console.log("📄 Unencrypted content:", unencryptedContent);
  console.log(
    "📄 Unencrypted content length:",
    unencryptedContent.length,
    "chars"
  );
  console.log("💎 Premium content:", premiumContent || "(none)");
  console.log(
    "💎 Premium content length:",
    premiumContent?.length || 0,
    "chars"
  );
  console.log("💰 Unlock price:", unlockPrice, "MIST");
  console.log("🏪 Market ID:", marketId);
  console.log("👤 User address:", userAddress);

  if (!COMMENT_REGISTRY_ID) {
    throw new Error(
      "COMMENT_REGISTRY_ID not configured. Please set NEXT_PUBLIC_COMMENT_REGISTRY_ID in environment variables."
    );
  }

  // Upload unencrypted content as plaintext (always visible)
  console.log("\n📤 STEP 1: Uploading unencrypted content to Walrus...");
  const unencryptedBytes = new TextEncoder().encode(unencryptedContent);
  console.log("   Unencrypted bytes length:", unencryptedBytes.length);
  const unencryptedCid = await uploadToWalrus(unencryptedBytes);
  console.log("✅ Unencrypted content uploaded to Walrus");
  console.log("   📍 Unencrypted CID:", unencryptedCid);

  // For backward compatibility, use unencrypted content as preview too
  const previewCid = unencryptedCid;
  console.log("   📍 Preview CID (same as unencrypted):", previewCid);

  // For premium content: upload placeholder if price is 0, or encrypted if price > 0
  let premiumCid: string;
  if (!premiumContent || unlockPrice === 0) {
    // No premium content or free comment - use empty string
    premiumCid = "";
    console.log("\n📤 STEP 2: No premium content (free comment)");
    console.log("   📍 Premium CID: (empty string)");
  } else {
    // Paid premium content - upload plaintext first (will be replaced with encrypted version)
    console.log(
      "\n📤 STEP 2: Uploading TEMPORARY premium content to Walrus (will be replaced)..."
    );
    const premiumBytes = new TextEncoder().encode(premiumContent);
    console.log("   Premium bytes length:", premiumBytes.length);
    premiumCid = await uploadToWalrus(premiumBytes);
    console.log("✅ TEMPORARY premium content uploaded");
    console.log("   📍 TEMPORARY Premium CID:", premiumCid);
    console.log(
      "   ⚠️ This will be REPLACED with encrypted version after comment creation"
    );
  }

  // Create comment on blockchain with unencrypted, preview and premium CIDs
  console.log("\n⛓️ STEP 3: Creating comment on blockchain...");
  const tx = new Transaction();
  const now = Date.now();
  console.log("   Transaction timestamp:", now);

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

  console.log("⏳ Executing comment creation transaction...");
  const result = await signAndExecute(tx);
  console.log("✅ Comment created on blockchain");
  console.log("   Transaction digest:", result.digest);

  if (!result.digest) {
    throw new Error("Transaction failed: no digest returned");
  }

  // Extract commentId from transaction result
  console.log("\n🔍 STEP 4: Extracting comment ID from transaction result...");
  console.log("   Full result:", JSON.stringify(result, null, 2));
  const commentId = await extractCommentId(result, suiClient, result.digest);
  console.log("✅ Comment ID extracted:", commentId);

  // For paid premium content: Encrypt with comment ID (matches Lumora pattern - unique ID per comment)
  if (premiumContent && unlockPrice > 0 && commentId) {
    console.log("\n🔐 STEP 5: Encrypting premium content with comment ID...");
    console.log("   Comment ID for encryption:", commentId);

    try {
      // Encrypt premium content with the comment's unique ID (just like Lumora uses unique conversation ID)
      const { encryptedObject } = await encryptComment(
        premiumContent,
        commentId, // Use the comment's own unique ID (like Lumora uses conversation ID)
        marketId,
        suiClient
      );

      console.log(
        "\n📤 STEP 6: Uploading ENCRYPTED premium content to Walrus..."
      );
      console.log("   Encrypted data length:", encryptedObject.length, "bytes");

      // Upload encrypted premium data (creates new CID)
      const encryptedCid = await uploadToWalrus(encryptedObject);
      console.log("✅ Encrypted premium content uploaded to Walrus");
      console.log("   📍 ENCRYPTED Premium CID:", encryptedCid);
      console.log("   ⚠️ This will REPLACE the temporary CID:", premiumCid);

      // Update comment's walrus_cid with encrypted version
      console.log(
        "\n⛓️ STEP 7: Updating comment's walrus_cid to encrypted version..."
      );
      const updateTx = new Transaction();
      updateTx.moveCall({
        target: `${PACKAGE_ID}::encrypted_comments::update_walrus_cid`,
        arguments: [
          updateTx.object(commentId),
          updateTx.pure.string(encryptedCid),
        ],
      });

      console.log("⏳ Executing walrus_cid update transaction...");
      await signAndExecute(updateTx);
      console.log("✅ Comment walrus_cid updated successfully");

      console.log("\n📊 FINAL WALRUS BLOB IDS:");
      console.log("   Unencrypted CID:", unencryptedCid);
      console.log("   Preview CID:", previewCid);
      console.log("   TEMPORARY Premium CID (discarded):", premiumCid);
      console.log("   FINAL Premium CID (encrypted):", encryptedCid);

      console.log("\n✅ Premium content encrypted with comment ID:", commentId);
      console.log("✅ Updated walrus_cid to encrypted version");
    } catch (error) {
      console.error("\n❌❌❌ ENCRYPTION/UPDATE ERROR:", error);
      console.error("Error type:", typeof error);
      if (error instanceof Error) {
        console.error("Error message:", error.message);
        console.error("Error stack:", error.stack);
      }
      // Continue anyway - comment is created with preview, just premium not encrypted
      throw new Error(
        `Comment created but premium encryption failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  console.log("\n📝📝📝 ===== POST ENCRYPTED COMMENT END ===== 📝📝📝\n");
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
  console.log("🔓 ===== DECRYPT COMMENT START =====");
  console.log("📋 Parameters:", {
    commentId,
    walrusCid,
    userAddress,
    unlockPrice,
    hasSignFunction: !!signPersonalMessage,
  });

  // For free comments (unlockPrice = 0), just fetch plaintext from Walrus
  if (unlockPrice === 0) {
    console.log("🆓 Free comment - fetching plaintext from Walrus");
    const plaintextBytes = await fetchFromWalrus(walrusCid);
    return new TextDecoder().decode(plaintextBytes);
  }

  console.log("🔐 Paid comment - starting SEAL decryption process");

  // For paid comments, decrypt using SEAL
  // Import SEAL SDK
  const seal = await import("@mysten/seal");
  const { SealClient, SessionKey } = seal;
  console.log("✅ SEAL SDK imported");

  // 1. Fetch encrypted data from Walrus
  let encryptedBytes: Uint8Array;
  try {
    console.log("📥 Fetching encrypted data from Walrus CID:", walrusCid);
    encryptedBytes = await fetchFromWalrus(walrusCid);
    if (!encryptedBytes || encryptedBytes.length === 0) {
      throw new Error(
        "Failed to fetch encrypted data from Walrus: data is empty"
      );
    }
    console.log("✅ Encrypted data fetched, length:", encryptedBytes.length);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error("❌ Failed to fetch from Walrus:", errorMsg);
    throw new Error(`Failed to fetch encrypted data from Walrus: ${errorMsg}`);
  }

  // 2. Skip access check - SEAL key servers will verify on-chain via seal_approve()
  // This avoids issues with devInspectTransactionBlock and lets SEAL handle verification
  // The seal_approve() function will check if user is author or in purchasers list
  // If access is denied, SEAL will reject the request with a clear error message
  console.log("⚙️ COMMENT_REGISTRY_ID:", COMMENT_REGISTRY_ID);

  if (!COMMENT_REGISTRY_ID) {
    throw new Error(
      "COMMENT_REGISTRY_ID not configured. Please set NEXT_PUBLIC_COMMENT_REGISTRY_ID in environment variables."
    );
  }

  // 3. Prepare comment ID for seal_approve transaction
  // Use the comment's unique ID (like Lumora uses conversation ID)
  console.log("🔑 Converting comment ID to bytes...");
  const commentIdBytes = hexToBytes(commentId);
  console.log("✅ Comment ID bytes length:", commentIdBytes.length);
  if (commentIdBytes.length !== 32) {
    throw new Error(
      `Invalid comment ID length: ${commentIdBytes.length}, expected 32`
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
      console.log("🔐 Creating/getting session key...");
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
      console.log("✅ Session key created/retrieved successfully");
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error || "undefined");
      console.error("❌ Error in getOrCreateSessionKey:", error);
      throw new Error(`Failed to create/get session key: ${errorMsg}`);
    }

    // 6. Create a transaction that calls seal_approve() for key server verification
    // Use the comment ID (like Lumora uses conversation ID - allows prefix matching)
    console.log("📝 Building seal_approve transaction...");
    const { Transaction } = await import("@mysten/sui/transactions");
    const tx = new Transaction();

    // Call seal_approve() with comment ID bytes, comment object, and registry
    // This EXACTLY matches Lumora's pattern: seal_approve(id_bytes, object, ...)
    const commentIdArray = Array.from(commentIdBytes);
    console.log(
      "🔢 Comment ID array (first 4 bytes):",
      commentIdArray.slice(0, 4)
    );

    tx.moveCall({
      target: `${PACKAGE_ID}::encrypted_comments::seal_approve`,
      arguments: [
        tx.pure.vector("u8", commentIdArray), // Comment ID bytes (what we encrypted with)
        tx.object(commentId), // Comment object (like Lumora passes conversation object)
        tx.object(COMMENT_REGISTRY_ID), // Registry object for access control check
      ],
    });

    // Build transaction bytes (only transaction kind, not full transaction)
    let txBytes: Uint8Array;
    try {
      console.log("🏗️ Building transaction bytes...");
      txBytes = await tx.build({
        client: suiClient,
        onlyTransactionKind: true,
      });
      if (!txBytes || txBytes.length === 0) {
        throw new Error("Transaction bytes are empty");
      }
      console.log(
        "✅ Transaction bytes built successfully, length:",
        txBytes.length
      );
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error || "undefined");
      console.error("❌ Error building transaction:", error);
      throw new Error(`Failed to build transaction: ${errorMsg}`);
    }

    // 6. Initialize SealClient with key server object IDs
    const serverObjectIds = [
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    ];
    console.log(
      "🖥️ Creating SealClient with",
      serverObjectIds.length,
      "servers"
    );

    let sealClient: any;
    try {
      sealClient = new SealClient({
        suiClient: suiClient as any,
        serverConfigs: serverObjectIds.map((id) => ({
          objectId: id,
          weight: 1,
        })),
        verifyKeyServers: false,
      });
      console.log("✅ SealClient created successfully");
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error || "undefined");
      console.error("❌ Error creating SealClient:", error);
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
      // ========== CRITICAL: RAW ERROR LOGGING ==========
      console.error("❌❌❌ ===== SEAL DECRYPT ERROR ===== ❌❌❌");
      console.error("🔍 RAW ERROR OBJECT:", error);
      console.error("🔍 ERROR TYPE:", typeof error);
      console.error("🔍 ERROR CONSTRUCTOR:", error?.constructor?.name);

      // Log the error as JSON to see all properties
      if (error && typeof error === "object") {
        try {
          console.error(
            "🔍 ERROR JSON:",
            JSON.stringify(error, Object.getOwnPropertyNames(error), 2)
          );
        } catch (e) {
          console.error("🔍 ERROR (could not stringify):", error);
        }
        console.error("🔍 ERROR KEYS:", Object.keys(error));
        console.error(
          "🔍 ERROR OWN PROPERTY NAMES:",
          Object.getOwnPropertyNames(error)
        );
      }

      // Extract error message - try EVERY possible source
      let errorMsg = "undefined";

      if (error instanceof Error) {
        console.error("🔍 ERROR instanceof Error - YES");
        console.error("🔍 error.message:", error.message);
        console.error("🔍 error.name:", error.name);
        console.error("🔍 error.stack:", error.stack);
        console.error("🔍 error.cause:", (error as any).cause);
        errorMsg = error.message || error.toString() || "Unknown error";
      } else if (typeof error === "string") {
        console.error("🔍 ERROR is string:", error);
        errorMsg = error;
      } else if (error && typeof error === "object") {
        console.error("🔍 ERROR is object - checking nested properties");
        console.error("🔍 (error as any).message:", (error as any).message);
        console.error("🔍 (error as any).error:", (error as any).error);
        console.error(
          "🔍 (error as any).error?.message:",
          (error as any).error?.message
        );
        console.error("🔍 (error as any).reason:", (error as any).reason);
        console.error("🔍 (error as any).code:", (error as any).code);
        console.error("🔍 (error as any).details:", (error as any).details);

        errorMsg =
          (error as any).message ||
          (error as any).error?.message ||
          (error as any).reason ||
          (error as any).details ||
          (error as any).toString?.() ||
          JSON.stringify(error) ||
          "Unknown error";
      } else if (error !== null && error !== undefined) {
        console.error("🔍 ERROR converted to string:", String(error));
        errorMsg = String(error);
      } else {
        console.error("🔍 ERROR is null or undefined");
      }

      console.error("🔍 FINAL EXTRACTED ERROR MESSAGE:", errorMsg);
      console.error("❌❌❌ ===== END ERROR LOG ===== ❌❌❌");

      // Check for specific error patterns
      if (errorMsg.includes("ID mismatch") || errorMsg.includes("id")) {
        console.error("⚠️ Detected 'ID mismatch' or 'id' in error message");
        throw new Error(
          `ID mismatch error: The comment was encrypted with comment ID "${commentId}" but there may be a mismatch. This should not happen - please contact support. RAW ERROR: ${errorMsg}`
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
