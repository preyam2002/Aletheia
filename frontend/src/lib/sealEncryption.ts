import { SuiClient } from "@mysten/sui/client";
import { fromHex, toHex } from "@mysten/bcs";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4001";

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
    const seal = await import("@mysten/seal") as any;
    const { AesGcm256, getAllowlistedKeyServers, retrieveKeyServers } = seal;

    // Get network
    const network = process.env.NEXT_PUBLIC_SUI_NETWORK || "testnet";
    const sealNetwork = network === "mainnet" ? "mainnet" : "testnet";

    // Get SEAL key servers
    const keyServerObjectIds = getAllowlistedKeyServers(sealNetwork as any);
    const keyServers = await retrieveKeyServers({
      objectIds: keyServerObjectIds,
      client: suiClient as any,
    });

    if (keyServers.length === 0) {
      throw new Error("No SEAL key servers available");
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

    console.log("Trade data bytes:", Array.from(tradeBytes));

    // Get package ID
    const packageId =
      process.env.NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID ||
      process.env.NEXT_PUBLIC_PACKAGE_ID ||
      "";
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

    console.log("✅ Trade data encrypted with SEAL");

    return {
      encryptedBytes: Array.from(result.encryptedObject),
      encryptionId,
      packageIdBytes,
    };
  } catch (error) {
    console.error("SEAL encryption error:", error);
    throw new Error(
      `Failed to encrypt trade data: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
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
    console.log("🔑 Requesting derived keys from SEAL key servers...");

    // Get SEAL configuration from backend
    const response = await fetch(
      `${BACKEND_URL}/api/sealed-markets/${request.marketId}/seal-config`
    );

    if (!response.ok) {
      throw new Error("Failed to fetch SEAL configuration");
    }

    const sealConfig = await response.json();
    console.log(
      `SEAL config: ${sealConfig.threshold} threshold, ${sealConfig.keyServers.length} key servers`
    );

    // Import SEAL SDK
    const seal = await import("@mysten/seal");

    // For SEAL key server requests, we need to:
    // 1. Connect to each key server
    // 2. Request a derived key for this specific encryption
    // 3. The key server will check on-chain access policy
    // 4. If approved, return the derived key

    // The actual SEAL key server protocol requires:
    // - Encrypted object ID
    // - Package ID (for access control)
    // - Proof of authorization (transaction signature)
    // - Key server URLs from the SEAL network

    // Get key server addresses from config
    const keyServerAddresses = sealConfig.keyServers || [];
    if (keyServerAddresses.length === 0) {
      throw new Error("No key server addresses in SEAL configuration");
    }

    // Request derived keys from each key server
    const derivedKeys: number[][] = [];
    const encryptedObjectId = request.encryptedObject;
    const packageId = request.packageId;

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
        // Note: This requires proper authentication and proof of authorization
        // The key server will verify on-chain access policy before returning the key
        const derivedKey = await requestKeyFromServer(
          keyServerUrl,
          encryptedObjectId.join(","), // Convert array to string for request
          packageId,
          request.encryptionId // Use encryption ID as proof placeholder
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
 * This is what the production implementation would use
 */
async function requestKeyFromServer(
  keyServerUrl: string,
  encryptedObjectId: string,
  packageId: string,
  proof: Uint8Array
): Promise<Uint8Array> {
  // Production implementation would:
  // 1. POST to key server with: { encryptedObjectId, packageId, proof }
  // 2. Key server verifies on-chain access policy
  // 3. If approved, returns BLS12-381 G1 derived key
  // 4. Client combines threshold keys to decrypt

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

  const { derivedKey } = await response.json();
  return new Uint8Array(derivedKey);
}

// Helper functions
function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.replace("0x", "");
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return (
    "0x" +
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  );
}
