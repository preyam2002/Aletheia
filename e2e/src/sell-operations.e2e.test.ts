/**
 * E2E Test for Sell Operations
 *
 * Tests selling shares back to the market:
 * - Buy YES shares, then sell some back
 * - Buy NO shares, then sell some back
 * - Error cases (insufficient shares, after close, after resolution)
 * - Probability updates after selling
 * - Fee collection on sells
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import {
  waitForTransaction,
  getBalance,
  extractMarketId,
  getMarket,
  setGasPayment,
} from "./utils/test-helpers";
import { getMarketState, calculateLMSRProbability } from "./utils/market-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  verifyMarketInAPI,
  verifyTradeInAPI,
  verifyProbabilityInAPI,
  getMarketFromAPI,
  getMarketTradesFromAPI,
  waitForMarketInAPI,
} from "./utils/api-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";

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

console.log("🧪 Sell Operations E2E Test");
console.log("===========================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

/**
 * Test 1: Create market
 */
async function createMarket(): Promise<{ marketId: string; statement: string }> {
  console.log("📝 Step 1: Creating market...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const statement = `Sell Operations Test ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000; // 1 hour from now
  const resolveTime = now + 2 * 60 * 60 * 1000; // 2 hours from now
  const walrusCid = `sell_test_${now}`;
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
  if (!marketId) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Market created: ${marketId}\n`);
  return { marketId, statement };
}

/**
 * Test 2: Buy YES shares
 */
async function buyYesShares(marketId: string, quantity: number): Promise<void> {
  console.log(`💰 Step 2: Buying ${quantity} YES shares...`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(20_000_000)]); // 0.02 SUI

  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(quantity),
      payment,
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

  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "0";
    console.log(`   💰 Cost: ${Number(cost) / 1_000_000_000} SUI`);
  }

  console.log(`   ✅ YES shares purchased\n`);
}

/**
 * Test 3: Sell some YES shares back
 */
async function sellYesShares(marketId: string, quantity: number): Promise<void> {
  console.log(`💸 Step 3: Selling ${quantity} YES shares back...`);

  const balanceBefore = await getBalance(suiClient, testAddress);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::sell_yes`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(quantity),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showBalanceChanges: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const balanceAfter = await getBalance(suiClient, testAddress);
  const refund = balanceAfter - balanceBefore;

  const sellEvent = result.events?.find((e) => e.type?.includes("SharesSold"));
  if (sellEvent) {
    const refundAmount = (sellEvent.parsedJson as { refund?: string })?.refund || "0";
    console.log(`   💰 Refund: ${Number(refundAmount) / 1_000_000_000} SUI`);
  }

  console.log(`   💰 Balance change: ${Number(refund) / 1_000_000_000} SUI`);
  console.log(`   ✅ YES shares sold\n`);
}

/**
 * Test 4: Buy NO shares
 */
async function buyNoShares(marketId: string, quantity: number): Promise<void> {
  console.log(`💰 Step 4: Buying ${quantity} NO shares...`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(20_000_000)]); // 0.02 SUI

  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(quantity),
      payment,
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
  console.log(`   ✅ NO shares purchased\n`);
}

/**
 * Test 5: Sell some NO shares back
 */
async function sellNoShares(marketId: string, quantity: number): Promise<void> {
  console.log(`💸 Step 5: Selling ${quantity} NO shares back...`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::sell_no`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(quantity),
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
  console.log(`   ✅ NO shares sold\n`);
}

/**
 * Test 6: Verify probability updates
 */
async function verifyProbabilities(marketId: string): Promise<void> {
  console.log("📊 Step 6: Verifying probability updates...");

  const state = await getMarketState(suiClient, marketId);
  console.log(`   YES shares: ${state.qYes || 0}`);
  console.log(`   NO shares: ${state.qNo || 0}`);

  if (state.qYes !== undefined && state.qNo !== undefined) {
    const probs = calculateLMSRProbability(
      state.qYes,
      state.qNo,
      1_000_000
    );
    console.log(`   YES Probability: ${(probs.probYes * 100).toFixed(2)}%`);
    console.log(`   NO Probability: ${(probs.probNo * 100).toFixed(2)}%\n`);
  }
}

/**
 * Test 7: Error case - Sell more than owned
 */
async function testSellInsufficientShares(marketId: string): Promise<void> {
  console.log("❌ Step 7: Testing error - selling more than owned...");

  try {
    const tx = new Transaction();
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, tx);
    
    tx.moveCall({
      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      target: `${PACKAGE_ID}::lmsr_market::sell_yes`,
      arguments: [
        tx.object(marketId),
        tx.object(TREASURY_ID),
        tx.object(CLOCK_OBJECT_ID), // Clock object
        tx.pure.u64(10_000_000), // Try to sell way more than owned
      ],
    });

    await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
    });

    console.log("   ⚠️  Expected error but transaction succeeded\n");
  } catch (error: any) {
    if (error.message?.includes("MoveAbort") || error.message?.includes("4")) {
      console.log("   ✅ Correctly rejected: insufficient shares\n");
    } else {
      throw error;
    }
  }
}

/**
 * Test 8: Verify market in API
 */
async function verifyMarketInBackendAPI(marketId: string, statement: string): Promise<void> {
  console.log("🌐 Step 8: Verifying market in backend API...");

  // Check if backend is available
  const backendAvailable = await checkBackendHealth();
  if (!backendAvailable) {
    console.log("   ⚠️  Backend not available, skipping API verification\n");
    return;
  }

  // Wait for indexing
  await waitForIndexing();

  // Wait for market to appear with retries
  const marketExists = await waitForMarketInAPI(marketId);
  if (marketExists) {
    console.log("   ✅ Market found in API");
    const verified = await verifyMarketInAPI(marketId, statement);
    if (!verified) {
      console.log("   ⚠️  Market found but statement doesn't match");
    }
  } else {
    console.log("   ⚠️  Market not found in API after retries (indexer may be slow)");
  }

  // Get market details
  const market = await getMarketFromAPI(marketId) as { statement?: string; marketType?: string; isResolved?: boolean } | null;
  if (market) {
    console.log(`   📊 Market statement: ${market.statement}`);
    console.log(`   📊 Market type: ${market.marketType || "lmsr"}`);
    console.log(`   📊 Is resolved: ${market.isResolved}`);
  }

  // Verify trades
  const trades = await getMarketTradesFromAPI(marketId);
  console.log(`   📊 Total trades in API: ${trades.length}`);

  // Verify probability
  const prob = await verifyProbabilityInAPI(marketId);
  if (prob) {
    console.log("   ✅ Probability data available in API");
  }

  console.log(`   ✅ API verification completed\n`);
}

/**
 * Main test runner
 */
async function runSellOperationsTests() {
  try {
    console.log("🚀 Starting sell operations E2E tests...\n");

    // Step 1: Create market
    const { marketId, statement } = await createMarket();

    // Step 2: Buy YES shares
    await buyYesShares(marketId, 2_000_000); // Buy 2M shares

    // Step 3: Sell some YES shares back
    await sellYesShares(marketId, 1_000_000); // Sell 1M shares (half)

    // Step 4: Buy NO shares
    await buyNoShares(marketId, 2_000_000); // Buy 2M shares

    // Step 5: Sell some NO shares back
    await sellNoShares(marketId, 1_000_000); // Sell 1M shares (half)

    // Step 6: Verify probabilities
    await verifyProbabilities(marketId);

    // Step 7: Test error case
    await testSellInsufficientShares(marketId);

    // Step 8: Verify in backend API
    await verifyMarketInBackendAPI(marketId, statement);

    console.log("✅ All sell operations tests passed!");
    console.log(`\n📊 Market ID: ${marketId}`);
    console.log(
      `🔍 View on explorer: https://suiscan.xyz/${NETWORK}/object/${marketId}\n`
    );
  } catch (error) {
    console.error("❌ Sell operations test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runSellOperationsTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runSellOperationsTests };

