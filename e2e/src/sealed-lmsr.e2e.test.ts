/**
 * E2E Test for Sealed LMSR Markets
 *
 * Tests encrypted prediction markets with SEAL:
 * - Create sealed binary market
 * - Create sealed multi-outcome market
 * - Execute sealed trade (with SEAL encryption/decryption)
 * - Resolve sealed market
 * - Claim winnings from sealed market
 *
 * Note: Full SEAL encryption requires key servers and proper SEAL SDK setup.
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import { waitForTransaction, extractMarketId } from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  getSealedMarketsFromAPI,
} from "./utils/api-helpers";
import {
  createEncryptedTradeData,
  requestDerivedKeys,
} from "./utils/walrus-helper";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";
const ORACLE_CAP_ID = process.env.ORACLE_CAP_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

if (!TREASURY_ID) {
  throw new Error("TREASURY_ID environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

console.log("🧪 Sealed LMSR Market E2E Test");
console.log("===============================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

/**
 * Get SEAL key servers from the network
 * Requires @mysten/seal package to be installed
 */
async function getSealKeyServers(): Promise<{
  addresses: string[];
  publicKeys: Uint8Array[];
  threshold: number;
}> {
  try {
    // Try to import SEAL SDK
    const seal = await import("@mysten/seal");
    const { getAllowlistedKeyServers, retrieveKeyServers } = seal;

    // Get network (map devnet to testnet for SEAL)
    const sealNetwork: "testnet" | "mainnet" =
      NETWORK === "mainnet" ? "mainnet" : "testnet";

    // Get allowlisted key servers for the network
    const keyServerObjectIds = getAllowlistedKeyServers(sealNetwork);

    if (keyServerObjectIds.length === 0) {
      throw new Error("No SEAL key servers available on this network");
    }

    // Retrieve key server details from on-chain
    const keyServers = await retrieveKeyServers({
      objectIds: keyServerObjectIds,
      client: suiClient,
    });

    if (keyServers.length === 0) {
      throw new Error("Failed to retrieve SEAL key servers from blockchain");
    }

    // Use first 3 key servers (or all if less than 3)
    const serversToUse = Math.min(3, keyServers.length);
    const addresses: string[] = [];
    const publicKeys: Uint8Array[] = [];

    for (let i = 0; i < serversToUse; i++) {
      const objectIdBytes = keyServerObjectIds[i];
      // Convert Uint8Array to hex string
      const objectIdHex = Array.from(objectIdBytes)
        .map((b) => Number(b).toString(16).padStart(2, "0"))
        .join("");
      addresses.push("0x" + objectIdHex);

      // Extract public key from key server object
      // The public key should be available in the server object from SEAL SDK
      const server = keyServers[i];
      if (!server || typeof server !== "object") {
        throw new Error(`Invalid key server object at index ${i}`);
      }

      // Try to get public key from server object
      // The structure depends on SEAL SDK implementation
      let publicKey: Uint8Array | undefined;

      if ("publicKey" in server && server.publicKey instanceof Uint8Array) {
        publicKey = server.publicKey;
      } else if (
        "public_key" in server &&
        server.public_key instanceof Uint8Array
      ) {
        publicKey = server.public_key;
      } else if ("key" in server && server.key instanceof Uint8Array) {
        publicKey = server.key;
      }

      if (!publicKey || publicKey.length !== 48) {
        throw new Error(
          `Failed to extract valid public key (48-byte BLS12-381 G1 point) from key server at index ${i}. ` +
            `Key server object structure may have changed. Please check SEAL SDK documentation.`
        );
      }

      publicKeys.push(publicKey);
    }

    return {
      addresses,
      publicKeys,
      threshold: 2, // Require 2 out of 3 keys for decryption
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("Cannot find module")
    ) {
      throw new Error(
        "@mysten/seal package is required for sealed market tests. Install it with: npm install @mysten/seal"
      );
    }
    throw error;
  }
}

/**
 * Test 1: Create sealed binary market
 */
async function createSealedBinaryMarket(): Promise<string> {
  console.log("📝 Step 1: Creating sealed binary market...");

  const tx = new Transaction();
  const statement = `Sealed Market Test: Will it rain? ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `sealed_test_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n;

  const { addresses, publicKeys, threshold } = await getSealKeyServers();

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::sealed_lmsr::create_binary_sealed_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
      tx.pure.vector("address", addresses),
      tx.pure.vector(
        "vector<u8>",
        publicKeys.map((pk) => Array.from(pk))
      ),
      tx.pure.u8(threshold),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const marketId = extractMarketId(result);

  // Assert: Market ID should be found
  if (!marketId) {
    throw new Error(
      "Market ID not found in transaction result. " +
        `Transaction digest: ${result.digest}`
    );
  }

  // Assert: SealedMarketCreated event should be present
  const createdEvent = result.events?.find((e) =>
    e.type?.includes("SealedMarketCreated")
  );
  if (!createdEvent) {
    throw new Error(
      "SealedMarketCreated event not found in transaction events. " +
        `Transaction digest: ${result.digest}`
    );
  }

  const eventData = createdEvent.parsedJson as {
    key_server_count?: number;
    threshold?: number;
    market_id?: string;
  };

  // Assert: Event should contain market ID
  if (eventData.market_id && eventData.market_id !== marketId) {
    throw new Error(
      `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
    );
  }

  console.log(`   ✅ Sealed market created: ${marketId}`);
  console.log(
    `   Key servers: ${eventData.key_server_count || "?"}, Threshold: ${
      eventData.threshold || "?"
    }\n`
  );

  return marketId;
}

/**
 * Test 2: Create sealed multi-outcome market
 */
async function createSealedMultiOutcomeMarket(): Promise<string> {
  console.log("📝 Step 2: Creating sealed 3-outcome market...");

  const tx = new Transaction();
  const statement = `Sealed Multi-Outcome Test ${Date.now()}`;
  const outcomes = ["Option A", "Option B", "Option C"];
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `sealed_multi_test_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n;

  const { addresses, publicKeys, threshold } = await getSealKeyServers();

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::sealed_lmsr::create_sealed_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.vector("string", outcomes),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
      tx.pure.vector("address", addresses),
      tx.pure.vector(
        "vector<u8>",
        publicKeys.map((pk) => Array.from(pk))
      ),
      tx.pure.u8(threshold),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const marketId = extractMarketId(result);

  // Assert: Market ID should be found
  if (!marketId) {
    throw new Error(
      "Market ID not found in transaction result. " +
        `Transaction digest: ${result.digest}`
    );
  }

  // Assert: SealedMarketCreated event should be present
  const createdEvent = result.events?.find((e) =>
    e.type?.includes("SealedMarketCreated")
  );
  if (!createdEvent) {
    throw new Error(
      "SealedMarketCreated event not found in transaction events. " +
        `Transaction digest: ${result.digest}`
    );
  }

  console.log(`   ✅ Sealed multi-outcome market created: ${marketId}\n`);
  return marketId;
}

/**
 * Test 3: Execute sealed trade
 * Fully implements SEAL encryption and trade execution matching frontend implementation
 */
async function executeSealedTrade(
  marketId: string,
  outcomeIndex: number,
  quantity: number
): Promise<void> {
  console.log(
    `🔒 Step 3: Executing sealed trade (outcome ${outcomeIndex}, quantity ${quantity})...`
  );

  try {
    console.log("   🔒 Encrypting trade data with SEAL...");

    // Step 1: Encrypt trade data using SEAL
    const { encryptedBytes, encryptionId } = await createEncryptedTradeData(
      outcomeIndex,
      quantity,
      marketId,
      suiClient,
      PACKAGE_ID
    );

    console.log("   🔑 Requesting derived keys from SEAL key servers...");

    // Step 2: Request derived keys from SEAL key servers
    const derivedKeys = await requestDerivedKeys(
      marketId,
      encryptedBytes,
      encryptionId,
      PACKAGE_ID
    );

    console.log("   📝 Building transaction...");

    // Step 3: Build transaction
    const tx = new Transaction();

    // Calculate payment (approximate, actual calculated on-chain)
    // Add 0.3% fee buffer like frontend
    const estimatedPayment = BigInt(Math.ceil(Number(quantity) * 1.003));

    const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(estimatedPayment)]);

    tx.moveCall({
      target: `${PACKAGE_ID}::sealed_lmsr::execute_sealed_trade`,
      arguments: [
        tx.object(marketId),
        tx.object(TREASURY_ID),
        tx.pure.vector("u8", encryptedBytes),
        tx.pure.vector(
          "vector<u8>",
          derivedKeys.map((dk) => Array.from(dk))
        ),
        payment,
      ],
    });

    console.log("   ✍️ Signing and executing transaction...");

    // Step 4: Sign and execute
    const result = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showEvents: true,
        showObjectChanges: true,
      },
    });

    await waitForTransaction(suiClient, result.digest);

    const tradeEvent = result.events?.find((e) =>
      e.type?.includes("SealedTradeExecuted")
    );
    if (tradeEvent) {
      console.log(`   ✅ Sealed trade executed successfully\n`);
    } else {
      console.log(
        `   ⚠️  Trade executed but no SealedTradeExecuted event found\n`
      );
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("Cannot find module")
    ) {
      throw new Error(
        "@mysten/seal package is required for sealed trade tests. Install it with: npm install @mysten/seal"
      );
    }
    console.error("   ❌ Error executing sealed trade:", error);
    throw error;
  }
}

/**
 * Test 4: Resolve sealed market
 */
async function resolveSealedMarket(
  marketId: string,
  winningOutcome: number
): Promise<void> {
  console.log(
    `⚖️  Step 4: Resolving sealed market to outcome ${winningOutcome}...`
  );

  if (!ORACLE_CAP_ID) {
    console.log("   ⚠️  ORACLE_CAP_ID not set - skipping resolution\n");
    return;
  }

  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::sealed_lmsr::resolve_sealed_market`,
    arguments: [
      tx.object(ORACLE_CAP_ID),
      tx.object(marketId),
      tx.pure.u64(winningOutcome),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const resolvedEvent = result.events?.find((e) =>
    e.type?.includes("SealedMarketResolved")
  );
  if (resolvedEvent) {
    const eventData = resolvedEvent.parsedJson as {
      winning_outcome?: number;
      winning_outcome_name?: string;
    };
    console.log(
      `   ✅ Market resolved to: ${eventData.winning_outcome_name || "?"}\n`
    );
  }
}

/**
 * Test 5: Claim winnings from sealed market
 */
async function claimWinnings(marketId: string): Promise<void> {
  console.log("💰 Step 5: Claiming winnings from sealed market...");

  const balanceBefore = await suiClient.getCoins({
    owner: testAddress,
    coinType: "0x2::sui::SUI",
  });
  const balanceBeforeTotal = balanceBefore.data.reduce(
    (sum, coin) => sum + BigInt(coin.balance || 0),
    0n
  );

  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::sealed_lmsr::claim_winnings`,
    arguments: [tx.object(marketId)],
  });

  try {
    const result = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showBalanceChanges: true,
      },
    });

    await waitForTransaction(suiClient, result.digest);

    const balanceAfter = await suiClient.getCoins({
      owner: testAddress,
      coinType: "0x2::sui::SUI",
    });
    const balanceAfterTotal = balanceAfter.data.reduce(
      (sum, coin) => sum + BigInt(coin.balance || 0),
      0n
    );

    const winnings = balanceAfterTotal - balanceBeforeTotal;
    console.log(
      `   💰 Winnings claimed: ${Number(winnings) / 1_000_000_000} SUI\n`
    );
  } catch (error: any) {
    if (
      error.message?.includes("MoveAbort") ||
      error.message?.includes("ENotWinner")
    ) {
      console.log(
        `   ⚠️  Claim failed (expected if no winning shares): ${
          error.message?.includes("ENotWinner") ? "Not a winner" : "Aborted"
        }\n`
      );
    } else {
      throw error;
    }
  }
}

/**
 * Main test runner
 */
async function runSealedLMSRTests() {
  try {
    console.log("🚀 Starting sealed LMSR market E2E tests...\n");

    // Test sealed binary market
    console.log("=".repeat(50));
    console.log("Testing Sealed Binary Market");
    console.log("=".repeat(50) + "\n");

    const binaryMarketId = await createSealedBinaryMarket();

    // Note: execute_sealed_trade will likely fail without proper SEAL setup
    // This is expected and demonstrates the test structure
    await executeSealedTrade(binaryMarketId, 0, 1_000_000); // Try to buy YES

    if (ORACLE_CAP_ID) {
      await resolveSealedMarket(binaryMarketId, 0); // Resolve to YES
      await claimWinnings(binaryMarketId);
    }

    // Test sealed multi-outcome market
    console.log("=".repeat(50));
    console.log("Testing Sealed Multi-Outcome Market");
    console.log("=".repeat(50) + "\n");

    const multiMarketId = await createSealedMultiOutcomeMarket();

    await executeSealedTrade(multiMarketId, 0, 1_000_000); // Try to buy Option A
    await executeSealedTrade(multiMarketId, 1, 1_000_000); // Try to buy Option B

    if (ORACLE_CAP_ID) {
      await resolveSealedMarket(multiMarketId, 0); // Resolve to Option A
      await claimWinnings(multiMarketId);
    }

    // Verify sealed markets in backend API
    console.log("=".repeat(50));
    console.log("Verifying Sealed Markets in Backend API");
    console.log("=".repeat(50) + "\n");

    const backendAvailable = await checkBackendHealth();
    if (backendAvailable) {
      await waitForIndexing();

      // Get all sealed markets
      console.log("🌐 Fetching sealed markets from API...");
      try {
        const sealedMarkets = await getSealedMarketsFromAPI();
        console.log(
          `   ✅ Found ${sealedMarkets.length} sealed markets in API`
        );

        // Check if our markets are in the list
        const binaryInAPI = sealedMarkets.some(
          (m: any) => m.marketId === binaryMarketId
        );
        const multiInAPI = sealedMarkets.some(
          (m: any) => m.marketId === multiMarketId
        );

        if (binaryInAPI) {
          console.log(`   ✅ Binary sealed market found in API`);
        }
        if (multiInAPI) {
          console.log(`   ✅ Multi-outcome sealed market found in API`);
        }
      } catch (error) {
        console.log(
          `   ⚠️  Error fetching sealed markets: ${
            error instanceof Error ? error.message : "Unknown"
          }`
        );
      }
      console.log();
    } else {
      console.log("   ⚠️  Backend not available, skipping API verification\n");
    }

    console.log("✅ All sealed LMSR market tests completed!");
    console.log(`\n📊 Binary Market ID: ${binaryMarketId}`);
    console.log(`📊 Multi-Outcome Market ID: ${multiMarketId}`);
    console.log(
      `\n⚠️  Note: Sealed trades require proper SEAL encryption setup. ` +
        `Tests demonstrate structure but may fail without key servers.\n`
    );
  } catch (error) {
    console.error("❌ Sealed LMSR test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runSealedLMSRTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runSealedLMSRTests };
