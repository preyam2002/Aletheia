/**
 * E2E Test for Multi-Outcome Markets
 *
 * Tests multi-outcome prediction markets with 3+ options
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";

dotenv.config();

const NETWORK = (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

console.log("🧪 Multi-Outcome Markets E2E Test");
console.log("=====================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

async function waitForTransaction(digest: string): Promise<void> {
  console.log(`   ⏳ Waiting for transaction: ${digest}`);
  await suiClient.waitForTransaction({ digest });
  console.log(`   ✅ Transaction confirmed\n`);
}

async function getBalance(): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: testAddress,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

async function testCreateMultiOutcomeMarket(): Promise<string> {
  console.log("📝 Test 1: Creating a multi-outcome market...");

  const balance = await getBalance();
  console.log(`   Current balance: ${Number(balance) / 1e9} SUI`);

  if (balance < 6_500_000n) {
    console.log("   ⚠️  Insufficient balance - skipping test");
    return "mock_market_id";
  }

  const tx = new Transaction();

  // Create multi-outcome market with 3 outcomes
  const statement = "Which team will win the championship?";
  const outcomes = ["Team A", "Team B", "Team C"];
  const closeTime = Date.now() + 5000; // 5 seconds from now
  const resolveTime = 0; // Immediately resolvable for testing
  const walrusCid = `multi_outcome_test_${Date.now()}`;
  const liquidityParam = 1000;
  const initialFunding = 100_000n; // 0.0001 SUI

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::multi_outcome_lmsr::create_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.vector('string', outcomes),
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

  await waitForTransaction(result.digest);

  const createdObjects = result.objectChanges?.filter(
    (change) => change.type === "created" && change.objectType?.includes("MultiOutcomeMarket")
  ) || [];

  if (createdObjects.length === 0) {
    throw new Error("Market ID not found");
  }

  const marketId = (createdObjects[0] as { objectId: string }).objectId;
  console.log(`   ✅ Multi-outcome market created: ${marketId}\n`);

  return marketId;
}

async function testBuyOutcomeShares(marketId: string, outcomeIndex: number): Promise<void> {
  console.log(`💰 Test 2: Buying shares for outcome ${outcomeIndex}...`);

  const tx = new Transaction();
  const sharesAmount = 50;
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000)]); // 0.0001 SUI

  tx.moveCall({
    target: `${PACKAGE_ID}::multi_outcome_lmsr::buy_outcome`,
    arguments: [
      tx.object(marketId),
      tx.pure.u64(outcomeIndex),
      tx.pure.u64(sharesAmount),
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

  await waitForTransaction(result.digest);
  console.log(`   ✅ Shares purchased for outcome ${outcomeIndex}\n`);
}

async function runMultiOutcomeTests() {
  try {
    console.log("🚀 Starting multi-outcome market tests...\n");

    const marketId = await testCreateMultiOutcomeMarket();

    if (marketId === "mock_market_id") {
      console.log("✅ Multi-outcome test skipped (insufficient balance)\n");
      return;
    }

    // Buy shares for different outcomes
    await testBuyOutcomeShares(marketId, 0); // Team A
    await testBuyOutcomeShares(marketId, 1); // Team B
    await testBuyOutcomeShares(marketId, 2); // Team C

    console.log("✅ Multi-outcome market tests passed!\n");
  } catch (error) {
    console.error("❌ Multi-outcome test failed:", error);
    process.exit(1);
  }
}

runMultiOutcomeTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});
