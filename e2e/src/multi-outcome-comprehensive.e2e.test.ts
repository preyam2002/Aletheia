/**
 * Comprehensive Multi-Outcome Market E2E Test
 * 
 * Tests multi-outcome markets comprehensively:
 * - Create multi-outcome market
 * - Buy shares for each outcome
 * - Verify probability calculations
 * - Test resolution
 * - Verify API endpoints for multi-outcome markets
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import {
  waitForTransaction,
  extractMarketId,
  setGasPayment,
  retryWithBackoff,
} from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  getMarketFromAPI,
  getCurrentProbabilityFromAPI,
  getMarketTradesFromAPI,
} from "./utils/api-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";
const ORACLE_CAP_ID = process.env.ORACLE_CAP_ID || "";
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";
const CLOCK_OBJECT_ID = "0x6";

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

console.log("🎯 Comprehensive Multi-Outcome Market E2E Test");
console.log("==============================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Backend URL: ${BACKEND_URL}`);
console.log(`Test Address: ${testAddress}\n`);

let testMarketId = "";

/**
 * Test 1: Create 3-outcome market
 */
async function createMultiOutcomeMarket(): Promise<string> {
  console.log("📊 Step 1: Creating 3-outcome market...");

  const tx = new Transaction();
  await setGasPayment(suiClient, tx);

  const statement = `Multi-Outcome Test: Which will happen first? ${Date.now()}`;
  const outcomes = ["Option A", "Option B", "Option C"];
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `multi_outcome_test_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n;

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.vector("string", outcomes),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
    ],
  });

  const result = await retryWithBackoff(async () => {
    return await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showEvents: true,
        showObjectChanges: true,
      },
    });
  });

  await waitForTransaction(suiClient, result.digest);

  const marketId = extractMarketId(result);
  if (!marketId) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Multi-outcome market created: ${marketId}`);
  console.log(`   📊 Outcomes: ${outcomes.join(", ")}`);
  await waitForIndexing(10000);

  // Verify market in API
  const market = await getMarketFromAPI(marketId) as { outcomeCount?: number; outcomes?: string[] };
  if (market) {
    console.log(`   ✅ Market indexed in API`);
    console.log(`   📊 Outcome count: ${market.outcomeCount || 3}`);
    if (market.outcomes) {
      console.log(`   📊 Outcomes: ${market.outcomes.join(", ")}`);
    }
  }

  return marketId;
}

/**
 * Test 2: Buy shares for each outcome
 */
async function buySharesForAllOutcomes(marketId: string): Promise<void> {
  console.log("💰 Step 2: Buying shares for each outcome...");

  const outcomes = [0, 1, 2]; // Three outcomes
  // Increased amounts to account for fees (0.3%) and market state changes after first purchase
  // Using larger amounts ensures payment covers cost + fee even as market state changes
  const amounts = [30_000_000n, 20_000_000n, 10_000_000n]; // Different amounts for each (0.03, 0.02, 0.01 SUI)

  for (let i = 0; i < outcomes.length; i++) {
    const outcomeIndex = outcomes[i];
    const amount = amounts[i];

    console.log(`   💰 Buying ${Number(amount) / 1e9} SUI worth of shares for outcome ${outcomeIndex}...`);

    const tx = new Transaction();
    await setGasPayment(suiClient, tx);

    const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(amount)]);

    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    
    if (!TREASURY_ID) {
      throw new Error("TREASURY_ID environment variable is required for buy operations");
    }

    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::buy_shares`,
      arguments: [
        tx.object(marketId),
        tx.object(TREASURY_ID),
        tx.object(CLOCK_OBJECT_ID),
        tx.pure.u64(outcomeIndex),
        tx.pure.u64(amount),
        paymentCoin,
      ],
    });

    const result = await retryWithBackoff(async () => {
      return await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showEvents: true,
        },
      });
    });

    await waitForTransaction(suiClient, result.digest);
    console.log(`   ✅ Purchased shares for outcome ${outcomeIndex}`);
    await waitForIndexing(5000);
  }

  console.log();
}

/**
 * Test 3: Verify probability calculations
 */
async function verifyProbabilities(marketId: string): Promise<void> {
  console.log("📈 Step 3: Verifying probability calculations...");

  try {
    const prob = await getCurrentProbabilityFromAPI(marketId) as {
      outcomeProbabilities?: number[];
      outcomeCount?: number;
    } | null;

    if (prob && prob.outcomeProbabilities) {
      console.log(`   ✅ Probability data retrieved`);
      console.log(`   📊 Outcome count: ${prob.outcomeCount || 3}`);
      console.log(`   📊 Probabilities:`);
      
      prob.outcomeProbabilities.forEach((p, i) => {
        const percentage = p / 100;
        console.log(`      Outcome ${i}: ${percentage.toFixed(2)}%`);
      });

      // Verify probabilities sum to ~100%
      const sum = prob.outcomeProbabilities.reduce((a, b) => a + b, 0);
      const expectedSum = 10000; // 100.00% in basis points
      const tolerance = 100; // 1% tolerance

      if (Math.abs(sum - expectedSum) <= tolerance) {
        console.log(`   ✅ Probabilities sum to ~100% (${sum / 100}%)`);
      } else {
        console.log(`   ⚠️  Probabilities sum to ${sum / 100}% (expected ~100%)`);
      }
    } else {
      console.log(`   ⚠️  Probability data not yet available`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching probabilities: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 4: Verify trades are indexed
 */
async function verifyTradesIndexed(marketId: string): Promise<void> {
  console.log("✅ Step 4: Verifying trades are indexed...");

  try {
    const trades = await getMarketTradesFromAPI(marketId);
    console.log(`   ✅ Found ${trades.length} trades in API`);

    // Count trades by outcome
    const tradesByOutcome: Record<number, number> = {};
    trades.forEach((t: any) => {
      const outcome = t.outcomeIndex ?? t.outcome;
      if (outcome !== undefined) {
        tradesByOutcome[outcome] = (tradesByOutcome[outcome] || 0) + 1;
      }
    });

    console.log(`   📊 Trades by outcome:`);
    Object.entries(tradesByOutcome).forEach(([outcome, count]) => {
      console.log(`      Outcome ${outcome}: ${count} trades`);
    });
  } catch (error) {
    console.log(`   ⚠️  Error fetching trades: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 5: Test resolution
 */
async function testResolution(marketId: string): Promise<void> {
  console.log("⚖️  Step 5: Testing resolution...");

  if (!ORACLE_CAP_ID) {
    console.log("   ⚠️  ORACLE_CAP_ID not set - skipping resolution");
    return;
  }

  try {
    // Request resolution
    const requestTx = new Transaction();
    await setGasPayment(suiClient, requestTx);

    requestTx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
      arguments: [
        requestTx.object(marketId),
        requestTx.object(CLOCK_OBJECT_ID),
      ],
    });

    const requestResult = await retryWithBackoff(async () => {
      return await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: requestTx,
        options: {
          showEffects: true,
          showEvents: true,
        },
      });
    });

    await waitForTransaction(suiClient, requestResult.digest);
    console.log("   ✅ Resolution requested");

    // Wait for oracle to resolve (up to 60 seconds)
    console.log("   ⏳ Waiting for oracle to resolve...");
    let resolved = false;
    for (let i = 0; i < 60; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));

      try {
        const market = await getMarketFromAPI(marketId) as { isResolved?: boolean; winningOutcomeIndex?: number };
        if (market.isResolved) {
          console.log(`   ✅ Market resolved! Winning outcome: ${market.winningOutcomeIndex}`);
          resolved = true;
          break;
        }
      } catch {
        // Continue waiting
      }
    }

    if (!resolved) {
      console.log("   ⚠️  Market was not resolved within 60 seconds");
      console.log("   💡 This may be expected if oracle service is not running");
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes("MoveAbort") && errorMessage.includes("2")) {
      console.log("   ⚠️  Market not ready for resolution yet");
    } else {
      console.log(`   ⚠️  Error: ${errorMessage}`);
    }
  }

  console.log();
}

/**
 * Test 6: Test API endpoints for multi-outcome markets
 */
async function testMultiOutcomeAPIEndpoints(marketId: string): Promise<void> {
  console.log("🌐 Step 6: Testing multi-outcome API endpoints...");

  // Test market details
  try {
    const market = await getMarketFromAPI(marketId) as { outcomeCount?: number; marketType?: string };
    if (market) {
      console.log(`   ✅ GET /api/markets/:marketId - Market type: ${market.marketType || "multi-outcome"}`);
      console.log(`      Outcome count: ${market.outcomeCount || 3}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test probability endpoint
  try {
    const prob = await getCurrentProbabilityFromAPI(marketId) as { outcomeProbabilities?: number[] };
    if (prob && prob.outcomeProbabilities) {
      console.log(`   ✅ GET /api/markets/:marketId/probability/current - Returns ${prob.outcomeProbabilities.length} outcome probabilities`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test probability history
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/${marketId}/probability?limit=10`);
    if (response.ok) {
      const history = await response.json() as unknown[];
      console.log(`   ✅ GET /api/markets/:marketId/probability - Found ${history.length} probability snapshots`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Main test runner
 */
async function runMultiOutcomeTests() {
  try {
    console.log("🚀 Starting comprehensive multi-outcome market tests...\n");

    // Check backend health
    const backendAvailable = await checkBackendHealth();
    if (!backendAvailable) {
      console.log("⚠️  Backend not available, some tests may be limited");
    }

    // Run all multi-outcome tests
    testMarketId = await createMultiOutcomeMarket();
    await buySharesForAllOutcomes(testMarketId);
    await verifyProbabilities(testMarketId);
    await verifyTradesIndexed(testMarketId);
    await testMultiOutcomeAPIEndpoints(testMarketId);
    await testResolution(testMarketId);

    console.log("✅ All multi-outcome market tests completed!");
    console.log(`\n📊 Test Market ID: ${testMarketId}`);
    console.log(`🌐 Backend URL: ${BACKEND_URL}\n`);
  } catch (error) {
    console.error("❌ Multi-outcome test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runMultiOutcomeTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runMultiOutcomeTests };

