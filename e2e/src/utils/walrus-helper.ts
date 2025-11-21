/**
 * Walrus/SEAL encryption helpers for E2E tests
 *
 * Note: Full SEAL encryption requires key servers and proper setup.
 * This helper provides simplified functions for testing.
 */

import type { SuiClient } from "@mysten/sui/client";

/**
 * Upload data to Walrus (simplified for testing)
 */
export async function uploadToWalrus(
  data: unknown,
  walrusPublisherUrl?: string,
  epochs: number = 5
): Promise<string> {
  const url =
    walrusPublisherUrl ||
    process.env.WALRUS_PUBLISHER_URL ||
    "https://publisher.walrus-testnet.walrus.space";

  try {
    // Use /v1/blobs endpoint with epochs parameter (matches frontend and oracle implementations)
    const response = await fetch(`${url}/v1/blobs?epochs=${epochs}`, {
      method: "PUT",
      body: typeof data === "string" ? data : JSON.stringify(data),
      headers: {
        "Content-Type":
          typeof data === "string"
            ? data.startsWith("{")
              ? "application/json"
              : "text/plain"
            : "application/json",
      },
    });

    if (!response.ok) {
      // Try to get response body for better error details
      let errorDetails = response.statusText;
      try {
        const errorBody = await response.text();
        if (errorBody) {
          errorDetails = `${response.statusText}: ${errorBody}`;
        }
      } catch {
        // Ignore if we can't read the error body
      }

      throw new Error(
        `Walrus upload failed: ${response.status} ${errorDetails} (URL: ${url}/v1/blobs?epochs=${epochs})`
      );
    }

    const walrusData = (await response.json()) as {
      newlyCreated?: { blobObject?: { blobId?: string } };
      alreadyCertified?: { blobId?: string };
      blobId?: string;
    };

    const extractedBlobId =
      walrusData.newlyCreated?.blobObject?.blobId ||
      walrusData.alreadyCertified?.blobId ||
      walrusData.blobId;

    if (!extractedBlobId) {
      throw new Error(
        `Failed to get blob ID from Walrus response: ${JSON.stringify(
          walrusData
        )}`
      );
    }

    return extractedBlobId;
  } catch (error) {
    // Re-throw if it's already our formatted error
    if (
      error instanceof Error &&
      error.message.includes("Walrus upload failed")
    ) {
      throw error;
    }

    // Handle network errors
    if (error instanceof TypeError && error.message.includes("fetch")) {
      throw new Error(
        `Failed to connect to Walrus service at ${url}/v1/blobs. ` +
          `Please verify the service is available and the URL is correct.`
      );
    }

    console.error(
      `Walrus upload failed: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
    throw new Error(
      `Failed to upload to Walrus: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }
}

/**
 * Helper: Convert hex string to Uint8Array
 */
function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.replace("0x", "");
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
  }
  return bytes;
}

/**
 * Helper: Convert Uint8Array to hex string
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Request derived keys from SEAL key servers via backend API
 * This matches the frontend implementation in frontend/src/lib/sealEncryption.ts
 */
export async function requestDerivedKeys(
  marketId: string,
  encryptedBytes: number[],
  encryptionId: Uint8Array,
  packageId: string
): Promise<number[][]> {
  const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";

  try {
    console.log("🔑 Requesting derived keys from SEAL key servers...");

    // Get SEAL configuration from backend
    const response = await fetch(
      `${BACKEND_URL}/api/sealed-markets/${marketId}/seal-config`
    );

    if (!response.ok) {
      throw new Error("Failed to fetch SEAL configuration");
    }

    const sealConfig = (await response.json()) as {
      threshold: number;
      keyServers: string[];
    };
    console.log(
      `SEAL config: ${sealConfig.threshold} threshold, ${sealConfig.keyServers.length} key servers`
    );

    // Get key server addresses from config
    const keyServerAddresses = sealConfig.keyServers || [];
    if (keyServerAddresses.length === 0) {
      throw new Error("No key server addresses in SEAL configuration");
    }

    // Request derived keys from each key server
    const derivedKeys: number[][] = [];

    // For each key server, request a derived key
    for (
      let i = 0;
      i < Math.min(sealConfig.threshold, keyServerAddresses.length);
      i++
    ) {
      const keyServerUrl = keyServerAddresses[i];

      if (!keyServerUrl) {
        throw new Error(`Key server address at index ${i} is missing`);
      }

      try {
        // Request derived key from key server
        const derivedKey = await requestKeyFromServer(
          keyServerUrl,
          encryptedBytes.join(","), // Convert array to string for request
          packageId,
          encryptionId
        );

        derivedKeys.push(Array.from(derivedKey));
        console.log(
          `  Derived key ${i + 1}/${
            sealConfig.threshold
          } received from ${keyServerUrl}`
        );
      } catch (error) {
        throw new Error(
          `Failed to request derived key from key server ${keyServerUrl}: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    }

    if (derivedKeys.length < sealConfig.threshold) {
      throw new Error(
        `Insufficient derived keys received: ${derivedKeys.length}/${sealConfig.threshold} required`
      );
    }

    console.log(
      `✅ Received ${derivedKeys.length} derived keys from SEAL key servers`
    );

    return derivedKeys;
  } catch (error) {
    console.error("Error requesting derived keys:", error);
    throw new Error(
      `Failed to request derived keys: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
}

/**
 * Request a derived key from a specific SEAL key server
 */
async function requestKeyFromServer(
  keyServerUrl: string,
  encryptedObjectId: string,
  packageId: string,
  proof: Uint8Array
): Promise<Uint8Array> {
  const response = await fetch(`${keyServerUrl}/derive-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      encryptedObjectId,
      packageId,
      proof: Array.from(proof),
    }),
  });

  if (!response.ok) {
    throw new Error(`Key server returned ${response.status}`);
  }

  const data = (await response.json()) as { derivedKey: number[] };
  return new Uint8Array(data.derivedKey);
}

/**
 * Create encrypted trade data for sealed markets using real SEAL encryption
 *
 * This implements the same encryption logic as frontend/src/lib/sealEncryption.ts
 * Note: For binary markets, outcomeIndex 0 = NO, 1 = YES
 *       For multi-outcome, outcomeIndex is the index of the outcome
 */
export async function createEncryptedTradeData(
  outcomeIndex: number,
  quantity: number,
  marketId: string,
  suiClient: SuiClient,
  packageId: string
): Promise<{
  encryptedBytes: number[];
  encryptionId: Uint8Array;
  packageIdBytes: Uint8Array;
}> {
  try {
    // Import SEAL SDK
    const seal = await import("@mysten/seal");
    const { SealClient, DemType } = seal;

    // Get network (map devnet to testnet for SEAL)
    const network = process.env.SUI_NETWORK || "testnet";
    const sealNetwork = network === "mainnet" ? "mainnet" : "testnet";

    // Define trusted Testnet Key Servers (matches sealed-lmsr.e2e.test.ts)
    const TESTNET_KEY_SERVERS = [
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    ];

    // Use testnet servers (SEAL doesn't support devnet yet)
    const keyServerIds =
      sealNetwork === "mainnet"
        ? [] // TODO: Add mainnet key servers when available
        : TESTNET_KEY_SERVERS;

    if (keyServerIds.length === 0) {
      throw new Error(`No SEAL key servers configured for ${sealNetwork}`);
    }

    // Create SealClient with key server configurations
    const sealClient = new SealClient({
      suiClient,
      serverConfigs: keyServerIds.map((id) => ({
        objectId: id,
        weight: 1,
      })),
      verifyKeyServers: true,
    });

    // Generate unique encryption ID
    const encryptionId = new Uint8Array(32);
    const timestamp = BigInt(Date.now());

    // Write timestamp (big-endian)
    const view = new DataView(encryptionId.buffer);
    view.setBigUint64(0, timestamp, false);

    // Fill rest with random bytes
    // Use Node.js crypto module
    const nodeCrypto = await import("crypto");
    nodeCrypto.webcrypto.getRandomValues(encryptionId.subarray(8));

    // Encode trade data as bytes
    // Format: [outcome_index (1 byte), quantity (8 bytes little-endian)]
    const tradeBytes = new Uint8Array(9);
    tradeBytes[0] = outcomeIndex;

    // Encode quantity as little-endian u64
    const amountView = new DataView(tradeBytes.buffer, 1, 8);
    const quantityBigInt = BigInt(quantity);
    amountView.setBigUint64(0, quantityBigInt, true); // true = little-endian

    // Get package ID bytes (for return value)
    const packageIdBytes = hexToBytes(packageId);

    // Create AAD (additional authenticated data)
    const aad = new TextEncoder().encode(`aletheia:sealed_trade`);

    // Convert encryption ID to hex string (SealClient expects string)
    const encryptionIdHex = bytesToHex(encryptionId);

    // Encrypt with threshold (e.g., 2 out of 2 key servers)
    const threshold = Math.min(2, keyServerIds.length);
    const result = await sealClient.encrypt({
      demType: DemType.AesGcm256,
      threshold,
      packageId: packageId, // Already a hex string
      id: encryptionIdHex, // Convert to hex string
      data: tradeBytes,
      aad,
    });

    return {
      encryptedBytes: Array.from(result.encryptedObject),
      encryptionId,
      packageIdBytes,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("Cannot find module")
    ) {
      throw new Error(
        "@mysten/seal package is required for sealed trade tests. Install it with: npm install @mysten/seal"
      );
    }
    throw new Error(
      `Failed to encrypt trade data: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
}
