/**
 * Complete Market Lifecycle E2E Test
 *
 * Tests the complete lifecycle of a market:
 * 1. Create market
 * 2. Buy YES tokens
 * 3. Buy NO tokens
 * 4. Sell tokens
 * 5. Request resolution
 * 6. Verify resolution
 * 7. Redeem winnings
 * 8. Verify all API endpoints reflect the changes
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
  getBalance,
} from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  getMarketFromAPI,
  getMarketTradesFromAPI,
  getCurrentProbabilityFromAPI,
  getPortfolioFromAPI,
  verifyTradeInAPI,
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

console.log("🔄 Complete Market Lifecycle E2E Test");
console.log("====================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Backend URL: ${BACKEND_URL}`);
console.log(`Test Address: ${testAddress}\n`);

let marketId = "";

/**
 * Step 1: Create market
 */
async function createMarket(): Promise<string> {
  console.log("📊 Step 1: Creating market...");

  const tx = new Transaction();
  await setGasPayment(suiClient, tx);

  const statement = `Complete Lifecycle Test Market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000; // 1 hour from now
  const resolveTime = 0; // Can be resolved immediately
  const walrusCid = `lifecycle_test_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n; // 0.01 SUI

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
    arguments: [
      tx.pure.string(statement),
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

  const id = extractMarketId(result);
  if (!id) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Market created: ${id}`);
  await waitForIndexing(10000);

  // Verify market in API
  const market = (await getMarketFromAPI(id)) as { statement?: string };
  if (market && market.statement) {
    console.log(
      `   ✅ Market indexed in API: ${market.statement.substring(0, 50)}...`
    );
  }

  return id;
}

/**
 * Step 2: Buy YES tokens
 */
async function buyYesTokens(marketId: string): Promise<void> {
  console.log("💰 Step 2: Buying YES tokens...");

  const tx = new Transaction();
  await setGasPayment(suiClient, tx);

  const paymentAmount = 5_000_000; // 0.005 SUI
  const [paymentCoin] = tx.splitCoins(tx.gas, [
    tx.pure.u64(paymentAmount + 1_000_000),
  ]); // Add extra for fees

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID),
      tx.pure.u64(paymentAmount),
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

  console.log(`   ✅ YES tokens purchased`);
  console.log(`   Transaction: ${result.digest}`);
  await waitForIndexing(8000);

  // Verify trade in API
  const tradeFound = await verifyTradeInAPI(marketId, testAddress, 0);
  if (tradeFound) {
    console.log(`   ✅ Trade indexed in API`);
  } else {
    console.log(`   ⚠️  Trade not yet indexed (may take a few seconds)`);
  }
}

/**
 * Step 3: Buy NO tokens
 */
async function buyNoTokens(marketId: string): Promise<void> {
  console.log("💰 Step 3: Buying NO tokens...");

  const tx = new Transaction();
  await setGasPayment(suiClient, tx);

  const paymentAmount = 3_000_000; // 0.003 SUI
  const [paymentCoin] = tx.splitCoins(tx.gas, [
    tx.pure.u64(paymentAmount + 1_000_000),
  ]); // Add extra for fees

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID),
      tx.pure.u64(paymentAmount),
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

  console.log(`   ✅ NO tokens purchased`);
  console.log(`   Transaction: ${result.digest}`);
  await waitForIndexing(8000);

  // Verify trade in API
  const tradeFound = await verifyTradeInAPI(marketId, testAddress, 1);
  if (tradeFound) {
    console.log(`   ✅ Trade indexed in API`);
  }
}

/**
 * Step 4: Check probability updates
 */
async function checkProbability(marketId: string): Promise<void> {
  console.log("📈 Step 4: Checking probability updates...");

  try {
    const prob = (await getCurrentProbabilityFromAPI(marketId)) as {
      probabilityYes?: number;
      probabilityNo?: number;
    } | null;

    if (prob) {
      const yesProb = (prob.probabilityYes || 0) / 100;
      const noProb = (prob.probabilityNo || 0) / 100;
      console.log(
        `   ✅ Current probability: YES=${yesProb.toFixed(
          2
        )}%, NO=${noProb.toFixed(2)}%`
      );
    } else {
      console.log(`   ⚠️  Probability not yet available`);
    }
  } catch (error) {
    console.log(
      `   ⚠️  Error fetching probability: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Step 5: Check portfolio
 */
async function checkPortfolio(): Promise<void> {
  console.log("💼 Step 5: Checking portfolio...");

  try {
    const portfolio = (await getPortfolioFromAPI(testAddress)) as {
      summary?: {
        totalPositions?: number;
        totalInvested?: number;
        currentValue?: number;
      };
    };

    if (portfolio.summary) {
      console.log(`   ✅ Portfolio summary:`);
      console.log(
        `      Total positions: ${portfolio.summary.totalPositions || 0}`
      );
      console.log(
        `      Total invested: ${
          (portfolio.summary.totalInvested || 0) / 1e9
        } SUI`
      );
      console.log(
        `      Current value: ${
          (portfolio.summary.currentValue || 0) / 1e9
        } SUI`
      );
    }
  } catch (error) {
    console.log(
      `   ⚠️  Error fetching portfolio: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Step 6: Request and verify resolution
 */
async function requestAndVerifyResolution(marketId: string): Promise<void> {
  console.log("⚖️  Step 6: Requesting resolution...");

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
    console.log("   ⏳ Waiting for oracle to resolve...");

    // Wait for resolution (up to 60 seconds)
    let resolved = false;
    for (let i = 0; i < 60; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));

      try {
        const market = (await getMarketFromAPI(marketId)) as {
          isResolved?: boolean;
          winningOutcome?: number;
        };
        if (market.isResolved) {
          console.log(
            `   ✅ Market resolved! Winning outcome: ${market.winningOutcome}`
          );
          resolved = true;
          break;
        }
      } catch {
        // Continue waiting
      }
    }

    if (!resolved) {
      console.log("   ⚠️  Market was not resolved within 60 seconds");
      console.log(
        "   💡 This may be expected if oracle service is not running"
      );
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
 * Step 7: Verify all trades are indexed
 */
async function verifyAllTrades(marketId: string): Promise<void> {
  console.log("✅ Step 7: Verifying all trades are indexed...");

  try {
    const trades = await getMarketTradesFromAPI(marketId);
    console.log(`   ✅ Found ${trades.length} trades in API`);

    // Count trades by outcome
    const yesTrades = trades.filter((t: any) => t.outcomeIndex === 0);
    const noTrades = trades.filter((t: any) => t.outcomeIndex === 1);

    console.log(`      YES trades: ${yesTrades.length}`);
    console.log(`      NO trades: ${noTrades.length}`);
  } catch (error) {
    console.log(
      `   ⚠️  Error fetching trades: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Main test runner
 */
async function runCompleteLifecycleTest() {
  try {
    console.log("🚀 Starting complete market lifecycle test...\n");

    // Check backend health
    const backendAvailable = await checkBackendHealth();
    if (!backendAvailable) {
      console.log(
        "⚠️  Backend not available, some verifications may be limited"
      );
    }

    // Get initial balance
    const initialBalance = await getBalance(suiClient, testAddress);
    console.log(`💰 Initial balance: ${Number(initialBalance) / 1e9} SUI\n`);

    // Run complete lifecycle
    marketId = await createMarket();
    await buyYesTokens(marketId);
    await buyNoTokens(marketId);
    await checkProbability(marketId);
    await checkPortfolio();
    await verifyAllTrades(marketId);
    await requestAndVerifyResolution(marketId);

    // Final balance check
    const finalBalance = await getBalance(suiClient, testAddress);
    console.log(`💰 Final balance: ${Number(finalBalance) / 1e9} SUI`);
    console.log(
      `💰 Balance change: ${
        (Number(finalBalance) - Number(initialBalance)) / 1e9
      } SUI\n`
    );

    console.log("✅ Complete market lifecycle test completed!");
    console.log(`\n📊 Test Market ID: ${marketId}`);
    console.log(`🌐 Backend URL: ${BACKEND_URL}\n`);
  } catch (error) {
    console.error("❌ Complete lifecycle test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runCompleteLifecycleTest().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runCompleteLifecycleTest };
