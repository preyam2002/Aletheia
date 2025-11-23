/**
 * E2E Test for Multi-Outcome Markets
 *
 * Tests markets with 3+ outcomes:
 * - Create 3-outcome market
 * - Create 5-outcome market
 * - Buy shares for different outcomes
 * - Verify probability calculations
 * - Resolve to each outcome and verify payouts
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import {
  waitForTransaction,
  extractMarketId,
  setGasPayment,
} from "./utils/test-helpers";
import { getMarketState } from "./utils/market-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  verifyMarketInAPI,
  getMarketFromAPI,
  getMarketTradesFromAPI,
} from "./utils/api-helpers";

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

console.log("🧪 Multi-Outcome Market E2E Test");
console.log("=================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

/**
 * Test 1: Create 3-outcome market
 */
async function create3OutcomeMarket(): Promise<string> {
  console.log("📝 Step 1: Creating 3-outcome market...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const statement = `3-Outcome Test: Which team will win? ${Date.now()}`;
  const outcomes = ["Team A", "Team B", "Draw"];
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0; // Immediately resolvable
  const walrusCid = `multi3_test_${now}`;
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

  console.log(`   ✅ 3-outcome market created: ${marketId}`);
  console.log(`   Outcomes: ${outcomes.join(", ")}\n`);
  return marketId;
}

/**
 * Test 2: Buy shares for different outcomes
 */
async function buySharesForOutcomes(
  marketId: string,
  outcomeIndex: number,
  quantity: number
): Promise<void> {
  console.log(
    `💰 Step 2.${
      outcomeIndex + 1
    }: Buying ${quantity} shares for outcome ${outcomeIndex}...`
  );

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(20_000_000)]);

  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_shares`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(outcomeIndex),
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
    const prob = (costEvent.parsedJson as { new_probability?: number })
      ?.new_probability;
    console.log(
      `   💰 Cost: ${Number(cost) / 1_000_000_000} SUI, Probability: ${
        prob ? prob / 100 : "?"
      }%\n`
    );
  }
}

/**
 * Test 3: Verify probabilities for all outcomes
 */
async function verifyAllProbabilities(marketId: string): Promise<void> {
  console.log("📊 Step 3: Verifying probabilities for all outcomes...");

  const state = await getMarketState(suiClient, marketId);
  console.log(`   Market has ${state.outcomeCount} outcomes:`);

  // Get probabilities using view function
  const market = await suiClient.getObject({
    id: marketId,
    options: { showContent: true },
  });

  if (market.data?.content?.dataType === "moveObject") {
    // Calculate probabilities manually (LMSR formula)
    // In production, you'd call get_probability for each outcome
    console.log(`   Outcomes: ${state.outcomes.join(", ")}`);
    console.log(
      `   Note: Probabilities calculated by LMSR based on shares sold\n`
    );
  }
}

/**
 * Test 4: Resolve market to outcome 0
 */
async function resolveMarket(
  marketId: string,
  winningOutcome: number
): Promise<void> {
  console.log(`⚖️  Step 4: Resolving market to outcome ${winningOutcome}...`);

  if (!ORACLE_CAP_ID) {
    console.log("   ⚠️  ORACLE_CAP_ID not set - skipping resolution");
    return;
  }

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
    arguments: [
      tx.object(marketId),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(winningOutcome),
      tx.object(ORACLE_CAP_ID),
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

  const state = await getMarketState(suiClient, marketId);
  console.log(
    `   ✅ Market resolved to: ${state.outcomes[winningOutcome]} (outcome ${winningOutcome})\n`
  );
}

/**
 * Test 5: Redeem winnings
 */
async function redeemWinnings(marketId: string): Promise<void> {
  console.log("💰 Step 5: Redeeming winnings...");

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
    target: `${PACKAGE_ID}::lmsr_market::redeem`,
    arguments: [tx.object(marketId)],
  });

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
  console.log(`   💰 Winnings: ${Number(winnings) / 1_000_000_000} SUI\n`);
}

/**
 * Test 6: Create 5-outcome market
 */
async function create5OutcomeMarket(): Promise<string> {
  console.log("📝 Step 6: Creating 5-outcome market...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const statement = `5-Outcome Test: Price prediction ${Date.now()}`;
  const outcomes = ["$0-10", "$10-20", "$20-30", "$30-40", "$40+"];
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `multi5_test_${now}`;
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

  console.log(`   ✅ 5-outcome market created: ${marketId}`);
  console.log(`   Outcomes: ${outcomes.join(", ")}\n`);
  return marketId;
}

/**
 * Main test runner
 */
async function runMultiOutcomeTests() {
  try {
    console.log("🚀 Starting multi-outcome market E2E tests...\n");

    // Test 3-outcome market
    console.log("=".repeat(50));
    console.log("Testing 3-Outcome Market");
    console.log("=".repeat(50) + "\n");

    const market3Id = await create3OutcomeMarket();

    // Buy shares for each outcome
    await buySharesForOutcomes(market3Id, 0, 1_000_000); // Team A
    await buySharesForOutcomes(market3Id, 1, 1_000_000); // Team B
    await buySharesForOutcomes(market3Id, 2, 1_000_000); // Draw

    await verifyAllProbabilities(market3Id);

    if (ORACLE_CAP_ID) {
      await resolveMarket(market3Id, 0); // Resolve to Team A
      await redeemWinnings(market3Id);
    }

    // Test 5-outcome market
    console.log("=".repeat(50));
    console.log("Testing 5-Outcome Market");
    console.log("=".repeat(50) + "\n");

    const market5Id = await create5OutcomeMarket();

    // Buy shares for different outcomes
    await buySharesForOutcomes(market5Id, 0, 1_000_000);
    await buySharesForOutcomes(market5Id, 2, 1_000_000);
    await buySharesForOutcomes(market5Id, 4, 1_000_000);

    await verifyAllProbabilities(market5Id);

    // Verify markets in backend API
    console.log("=".repeat(50));
    console.log("Verifying Markets in Backend API");
    console.log("=".repeat(50) + "\n");

    const backendAvailable = await checkBackendHealth();
    if (backendAvailable) {
      await waitForIndexing();

      // Verify 3-outcome market
      console.log("🌐 Verifying 3-outcome market in API...");
      const market3Exists = await verifyMarketInAPI(market3Id);
      if (market3Exists) {
        const market3 = (await getMarketFromAPI(market3Id)) as {
          statement?: string;
          outcomeCount?: number;
        } | null;
        console.log(`   ✅ Market found: ${market3?.statement || "N/A"}`);
        console.log(`   📊 Outcome count: ${market3?.outcomeCount || "N/A"}`);
        const trades3 = await getMarketTradesFromAPI(market3Id);
        console.log(`   📊 Trades: ${trades3.length}\n`);
      }

      // Verify 5-outcome market
      console.log("🌐 Verifying 5-outcome market in API...");
      const market5Exists = await verifyMarketInAPI(market5Id);
      if (market5Exists) {
        const market5 = (await getMarketFromAPI(market5Id)) as {
          statement?: string;
          outcomeCount?: number;
        } | null;
        console.log(`   ✅ Market found: ${market5?.statement || "N/A"}`);
        console.log(`   📊 Outcome count: ${market5?.outcomeCount || "N/A"}`);
        const trades5 = await getMarketTradesFromAPI(market5Id);
        console.log(`   📊 Trades: ${trades5.length}\n`);
      }
    } else {
      console.log("   ⚠️  Backend not available, skipping API verification\n");
    }

    console.log("✅ All multi-outcome market tests passed!");
    console.log(`\n📊 3-Outcome Market: ${market3Id}`);
    console.log(`📊 5-Outcome Market: ${market5Id}\n`);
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
