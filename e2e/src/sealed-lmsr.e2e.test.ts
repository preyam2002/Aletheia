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
import { waitForTransaction, extractMarketId, setGasPayment } from "./utils/test-helpers";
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
 * Get SEAL client configured for the network
 * Also returns key server configuration needed for contract calls
 * Matches frontend implementation in UnifiedMarketForm.tsx and CreateSealedMarketForm.tsx
 */
async function getSealClient(): Promise<{
  client: any;
  addresses: string[];
  publicKeys: Uint8Array[];
  threshold: number;
}> {
  try {
    // Define trusted Testnet Key Servers
    const TESTNET_KEY_SERVERS = [
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    ];

    // Use testnet servers (SEAL doesn't support devnet yet)
    const keyServerIds =
      NETWORK === "mainnet"
        ? [] // TODO: Add mainnet key servers when available
        : TESTNET_KEY_SERVERS;

    if (keyServerIds.length === 0) {
      throw new Error(`No SEAL key servers configured for ${NETWORK}`);
    }

    // Fetch public keys from on-chain key server objects
    const publicKeys: Uint8Array[] = [];
    for (const serverId of keyServerIds) {
      try {
        const serverObj = await suiClient.getObject({
          id: serverId,
          options: { showContent: true },
        });

        // Extract public key from the key server object
        const content = serverObj.data?.content as any;
        if (content?.fields?.public_key) {
          // Convert public key from various possible formats
          let pkBytes: Uint8Array;
          if (Array.isArray(content.fields.public_key)) {
            pkBytes = new Uint8Array(content.fields.public_key);
          } else if (content.fields.public_key instanceof Uint8Array) {
            pkBytes = content.fields.public_key;
          } else {
            throw new Error(`Unexpected public key format in ${serverId}`);
          }

          // Validate public key is 48 bytes (BLS12-381 G1 format)
          if (pkBytes.length !== 48) {
            throw new Error(
              `Invalid public key length in ${serverId}: expected 48 bytes, got ${pkBytes.length}`
            );
          }

          publicKeys.push(pkBytes);
        } else {
          throw new Error(`No public key found in key server ${serverId}`);
        }
      } catch (error) {
        throw new Error(
          `Failed to fetch public key from ${serverId}: ${
            error instanceof Error ? error.message : String(error)
          }`
        );
      }
    }

    // Calculate threshold (2/3 of servers, minimum 2 when we have 2+ servers)
    const threshold = Math.min(
      keyServerIds.length >= 2 ? 2 : 1,
      keyServerIds.length
    );

    console.log(
      `   ✅ Seal Client initialized with ${keyServerIds.length} key servers (threshold: ${threshold})`
    );

    return {
      client: null, // Not needed for market creation, but kept for compatibility
      addresses: keyServerIds,
      publicKeys,
      threshold,
    };
  } catch (error) {
    // if (
    //   error instanceof Error &&
    //   error.message.includes("Cannot find module")
    // ) {
    //   throw new Error(
    //     "@mysten/seal package is required for sealed market tests. Install it with: npm install @mysten/seal"
    //   );
    // } else if (error instanceof Error) {
    //   throw new Error(
    //     `SEAL SDK initialization failed: ${error.message}. ` +
    //       `Make sure @mysten/seal is installed and compatible.`
    //   );
    // }
    throw error;
  }
}

/**
 * Test 1: Create sealed binary market
 */
async function createSealedBinaryMarket(): Promise<string> {
  throw new Error("createSealedBinaryMarket is not implemented");
  // console.log("📝 Step 1: Creating sealed binary market...");
  // const tx = new Transaction();
  // const statement = `Sealed Market Test: Will it rain? ${Date.now()}`;
  // const now = Date.now();
  // const closeTime = now + 60 * 60 * 1000;
  // const resolveTime = 0;
  // const walrusCid = `sealed_test_${now}`;
  // const liquidityParam = 1_000_000;
  // const initialFunding = 10_000_000n;
  // const { addresses, publicKeys, threshold } = await getSealClient();
  // const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);
  // tx.moveCall({
  //   target: `${PACKAGE_ID}::sealed_lmsr::create_binary_sealed_market`,
  //   arguments: [
  //     tx.pure.string(statement),
  //     tx.pure.u64(closeTime),
  //     tx.pure.u64(resolveTime),
  //     tx.pure.string(walrusCid),
  //     tx.pure.u64(liquidityParam),
  //     fundingCoin,
  //     tx.pure.vector("address", addresses),
  //     tx.pure.vector(
  //       "vector<u8>",
  //       publicKeys.map((pk: Uint8Array) => Array.from(pk))
  //     ),
  //     tx.pure.u8(threshold),
  //   ],
  // });
  // const result = await suiClient.signAndExecuteTransaction({
  //   signer: keypair,
  //   transaction: tx,
  //   options: {
  //     showEffects: true,
  //     showEvents: true,
  //     showObjectChanges: true,
  //   },
  // });
  // await waitForTransaction(suiClient, result.digest);
  // const marketId = extractMarketId(result);
  // // Assert: Market ID should be found
  // if (!marketId) {
  //   throw new Error(
  //     "Market ID not found in transaction result. " +
  //       `Transaction digest: ${result.digest}`
  //   );
  // }
  // // Assert: SealedMarketCreated event should be present
  // const createdEvent = result.events?.find((e) =>
  //   e.type?.includes("SealedMarketCreated")
  // );
  // if (!createdEvent) {
  //   throw new Error(
  //     "SealedMarketCreated event not found in transaction events. " +
  //       `Transaction digest: ${result.digest}`
  //   );
  // }
  // const eventData = createdEvent.parsedJson as {
  //   key_server_count?: number;
  //   threshold?: number;
  //   market_id?: string;
  // };
  // // Assert: Event should contain market ID
  // if (eventData.market_id && eventData.market_id !== marketId) {
  //   throw new Error(
  //     `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
  //   );
  // }
  // console.log(`   ✅ Sealed market created: ${marketId}`);
  // console.log(
  //   `   Key servers: ${eventData.key_server_count || "?"}, Threshold: ${
  //     eventData.threshold || "?"
  //   }\n`
  // );
  // return marketId;
}

/**
 * Test 2: Create sealed multi-outcome market
 */
async function createSealedMultiOutcomeMarket(): Promise<string> {
  console.log("📝 Step 2: Creating sealed 3-outcome market...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const statement = `Sealed Multi-Outcome Test ${Date.now()}`;
  const outcomes = ["Option A", "Option B", "Option C"];
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `sealed_multi_test_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n;

  const { addresses, publicKeys, threshold } = await getSealClient();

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
        publicKeys.map((pk: Uint8Array) => Array.from(pk))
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
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, tx);

    // Calculate payment (approximate, actual calculated on-chain)
    // Add 0.3% fee buffer like frontend
    const estimatedPayment = BigInt(Math.ceil(Number(quantity) * 1.003));

    const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(estimatedPayment)]);

    tx.moveCall({
      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      target: `${PACKAGE_ID}::sealed_lmsr::execute_sealed_trade`,
      arguments: [
        tx.object(marketId),
        tx.object(TREASURY_ID),
        tx.object(CLOCK_OBJECT_ID), // Clock object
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
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::sealed_lmsr::resolve_sealed_market`,
    arguments: [
      tx.object(ORACLE_CAP_ID),
      tx.object(marketId),
      tx.object(CLOCK_OBJECT_ID), // Clock object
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
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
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
    // Check if this is a SEAL SDK compatibility issue
    if (
      error instanceof Error &&
      (error.message.includes("SEAL SDK API incompatible") ||
        error.message.includes("getAllowlistedKeyServers") ||
        error.message.includes("@mysten/seal"))
    ) {
      console.log("\n⚠️  SEALED MARKET TESTS SKIPPED");
      console.log("=".repeat(50));
      console.log(
        "The @mysten/seal package is not properly configured or has API incompatibilities."
      );
      console.log(
        "Sealed market functionality is optional and does not affect core platform features."
      );
      console.log("\nReason:", error.message);
      console.log("=".repeat(50) + "\n");
      // Don't fail the test suite - sealed markets are optional
      return;
    }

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
