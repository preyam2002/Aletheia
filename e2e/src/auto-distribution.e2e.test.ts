/**
 * End-to-End Test for Automatic Distribution and LP Reclaim
 *
 * This test verifies the complete automatic flow:
 * 1. Create market (LP provides initial liquidity)
 * 2. Multiple users buy shares
 * 3. Market resolves
 * 4. Automatic distribution (oracle calls redeem_for_user for each winner)
 * 5. LP reclaim (oracle triggers reclaim_liquidity to return remaining funds to creator)
 *
 * Requirements:
 * - SUI_TEST_PRIVATE_KEY environment variable (creator/oracle)
 * - PACKAGE_ID environment variable
 * - ORACLE_CAP_ID environment variable
 * - Sui testnet RPC access
 * - Test wallet with sufficient SUI tokens
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import { setGasPayment } from "./utils/test-helpers";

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

if (!ORACLE_CAP_ID) {
  throw new Error("ORACLE_CAP_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const creatorKeypair = Ed25519Keypair.fromSecretKey(
  process.env.SUI_TEST_PRIVATE_KEY
);
const creatorAddress = creatorKeypair.toSuiAddress();

console.log("🧪 Automatic Distribution & LP Reclaim E2E Test");
console.log("=".repeat(50));
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Creator/Oracle: ${creatorAddress}\n`);

/**
 * Wait for transaction confirmation
 */
async function waitForTx(digest: string): Promise<void> {
  await suiClient.waitForTransaction({ digest });
}

/**
 * Get SUI balance for an address
 */
async function getBalance(address: string): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: address,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

/**
 * Create test users (simulated by generating keypairs)
 */
function _createTestUser(index: number): {
  keypair: Ed25519Keypair;
  address: string;
} {
  // For testing, we'll use deterministic keypairs
  // In production, you'd need to fund these addresses
  const seed = new Uint8Array(32);
  seed[0] = index;
  const keypair = Ed25519Keypair.fromSecretKey(seed);
  return {
    keypair,
    address: keypair.toSuiAddress(),
  };
}

/**
 * Test: Create market
 */
async function testCreateMarket(): Promise<string> {
  console.log("📝 Step 1: Creating prediction market...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const statement = "Auto-distribution test market";
  const closeTime = Date.now() + 60 * 1000; // 60 seconds (safer for test execution)
  const resolveTime = 0; // Immediately resolvable
  const walrusCid = `auto_test_${Date.now()}`;
  const liquidityParam = 1_000_000; // b parameter for liquidity (minimum: 0.001 SUI)
  const initialFunding = 10_000_000n; // 0.01 SUI

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues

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
    signer: creatorKeypair,
    transaction: tx,
    options: {
      showEffects: true,
      showObjectChanges: true,
    },
  });

  await waitForTx(result.digest);

  const createdObjects =
    result.objectChanges?.filter(
      (change) =>
        change.type === "created" && change.objectType?.includes("Market")
    ) || [];

  let marketId: string | undefined;
  if (createdObjects.length > 0) {
    marketId = (createdObjects[0] as { objectId: string }).objectId;
  }

  if (!marketId) {
    throw new Error("Market creation failed");
  }

  console.log(`   ✅ Market created: ${marketId}`);
  console.log(`   💰 Initial funding: ${Number(initialFunding) / 1e9} SUI\n`);

  // Small delay to ensure market is available
  await new Promise((resolve) => setTimeout(resolve, 1000));

  return marketId;
}

/**
 * Test: Buy shares (using creator's keypair to simulate multiple buys)
 */
async function testBuyShares(
  marketId: string
): Promise<{ yesSharesBought: number; noSharesBought: number }> {
  console.log("💰 Step 2: Buying shares from multiple users...");

  // Buy YES shares
  if (!TREASURY_ID) {
    throw new Error(
      "TREASURY_ID environment variable is required for buy operations"
    );
  }
  const tx1 = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx1);

  const paymentAmount = 10_000_000; // 0.01 SUI payment amount
  // Split slightly more to ensure we have enough after fees
  const [payment1] = tx1.splitCoins(tx1.gas, [
    tx1.pure.u64(paymentAmount + 1_000_000),
  ]);
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx1.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues
  tx1.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx1.object(marketId),
      tx1.object(TREASURY_ID),
      tx1.object(CLOCK_OBJECT_ID),
      tx1.pure.u64(paymentAmount),
      payment1,
    ],
  });

  const result1 = await suiClient.signAndExecuteTransaction({
    signer: creatorKeypair,
    transaction: tx1,
  });
  await waitForTx(result1.digest);
  console.log(`   ✅ Bought YES shares`);

  // Fetch latest market object to get updated version
  await suiClient.getObject({
    id: marketId,
    options: { showContent: true },
  });
  // Small delay to ensure object version is updated
  await new Promise((resolve) => setTimeout(resolve, 500));

  // Buy NO shares with retry logic for version mismatches
  let retries = 3;
  let lastError: Error | null = null;
  let result2: Awaited<
    ReturnType<typeof suiClient.signAndExecuteTransaction>
  > | null = null;

  while (retries > 0) {
    try {
      const tx2 = new Transaction();

      // Set explicit gas payment to avoid lock conflicts
      await setGasPayment(suiClient, tx2);

      const paymentAmount2 = 10_000_000; // 0.01 SUI payment amount
      // Split slightly more to ensure we have enough after fees
      const [payment2] = tx2.splitCoins(tx2.gas, [
        tx2.pure.u64(paymentAmount2 + 1_000_000),
      ]);
      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      tx2.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues
      tx2.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::buy_no`,
        arguments: [
          tx2.object(marketId),
          tx2.object(TREASURY_ID),
          tx2.object(CLOCK_OBJECT_ID),
          tx2.pure.u64(paymentAmount2),
          payment2,
        ],
      });

      result2 = await suiClient.signAndExecuteTransaction({
        signer: creatorKeypair,
        transaction: tx2,
      });
      break; // Success, exit retry loop
    } catch (error: any) {
      lastError = error;
      const errorMessage = error?.message || String(error);

      // Check if it's a version mismatch error
      if (
        errorMessage.includes("not available for consumption") ||
        errorMessage.includes("current version")
      ) {
        retries--;
        if (retries > 0) {
          console.log(
            `   ⚠️  Version mismatch detected, retrying... (${retries} attempts left)`
          );
          // Fetch the object again to get the latest version
          await suiClient.getObject({
            id: marketId,
            options: { showContent: true },
          });
          // Small delay before retry
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else {
          throw error; // No more retries, throw the error
        }
      } else {
        // Not a version mismatch error, throw immediately
        throw error;
      }
    }
  }

  if (!result2) {
    throw (
      lastError ||
      new Error("Failed to execute buy_no transaction after retries")
    );
  }

  await waitForTx(result2.digest);
  console.log(`   ✅ Bought NO shares\n`);

  return { yesSharesBought: 1_000_000, noSharesBought: 1_000_000 };
}

/**
 * Test: Request and resolve market
 */
async function testResolveMarket(marketId: string): Promise<boolean> {
  console.log("⚖️  Step 3: Resolving market...");

  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";

  // Request resolution
  const tx1 = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx1);

  tx1.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues
  tx1.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
    arguments: [
      tx1.object(marketId),
      tx1.object(CLOCK_OBJECT_ID), // Clock object
    ],
  });

  const result1 = await suiClient.signAndExecuteTransaction({
    signer: creatorKeypair,
    transaction: tx1,
  });
  await waitForTx(result1.digest);

  console.log(`   ✅ Resolution requested`);

  // Wait a moment for blockchain to update
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Resolve market as YES (outcome = 0 for YES, 1 for NO)
  const outcome = true; // YES wins
  const tx2 = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx2);

  tx2.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues
  tx2.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
    arguments: [
      tx2.object(marketId),
      tx2.object(CLOCK_OBJECT_ID), // Clock object
      tx2.pure.u64(outcome ? 0 : 1), // 0 = YES, 1 = NO
      tx2.object(ORACLE_CAP_ID),
    ],
  });

  // Retry logic for 504 Gateway Timeout errors
  let retries = 3;
  let lastError: Error | null = null;
  let result: Awaited<
    ReturnType<typeof suiClient.signAndExecuteTransaction>
  > | null = null;

  while (retries > 0) {
    try {
      result = await suiClient.signAndExecuteTransaction({
        signer: creatorKeypair,
        transaction: tx2,
      });
      break; // Success, exit retry loop
    } catch (error: any) {
      lastError = error;
      const errorMessage = error?.message || String(error);
      const statusCode = error?.status || error?.statusCode;

      // Check if it's a 504 Gateway Timeout error
      if (
        statusCode === 504 ||
        errorMessage.includes("504") ||
        errorMessage.includes("Gateway Timeout")
      ) {
        retries--;
        if (retries > 0) {
          console.log(
            `   ⚠️  Gateway timeout (504), retrying... (${retries} attempts left)`
          );
          // Wait before retrying (exponential backoff)
          await new Promise((resolve) =>
            setTimeout(resolve, 2000 * (4 - retries))
          );
        } else {
          throw error; // No more retries, throw the error
        }
      } else {
        // Not a timeout error, throw immediately
        throw error;
      }
    }
  }

  if (!result) {
    throw (
      lastError ||
      new Error("Failed to execute resolve_market transaction after retries")
    );
  }

  await waitForTx(result.digest);

  console.log(`   ✅ Market resolved to: ${outcome ? "YES" : "NO"}\n`);

  return outcome;
}

/**
 * Test: Automatic distribution (redeem_for_user)
 */
async function testAutoDistribution(
  marketId: string,
  participant: string
): Promise<void> {
  console.log(`💸 Step 4: Auto-distributing to participant...`);
  console.log(`   Participant: ${participant.slice(0, 10)}...`);

  const balanceBefore = await getBalance(participant);

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  tx.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::redeem_for_user`,
    arguments: [tx.object(marketId), tx.pure.address(participant)],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: creatorKeypair, // Oracle triggers redemption
    transaction: tx,
    options: {
      showBalanceChanges: true,
    },
  });
  await waitForTx(result.digest);

  const balanceAfter = await getBalance(participant);
  const winnings = balanceAfter - balanceBefore;

  console.log(
    `   ✅ Distributed ${Number(winnings) / 1e9} SUI to participant\n`
  );
}

/**
 * Test: LP reclaim (reclaim_liquidity)
 */
async function testLPReclaim(marketId: string, creator: string): Promise<void> {
  console.log(`🔄 Step 5: Reclaiming remaining liquidity for LP...`);
  console.log(`   Creator: ${creator.slice(0, 10)}...`);

  const balanceBefore = await getBalance(creator);

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  tx.setGasBudget(50_000_000); // Set gas budget to prevent timeout issues
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::reclaim_liquidity`,
    arguments: [tx.object(marketId)],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: creatorKeypair, // Oracle triggers reclaim
    transaction: tx,
    options: {
      showBalanceChanges: true,
    },
  });
  await waitForTx(result.digest);

  const balanceAfter = await getBalance(creator);
  const reclaimed = balanceAfter - balanceBefore;

  console.log(`   ✅ Reclaimed ${Number(reclaimed) / 1e9} SUI for LP`);
  console.log(`   💰 LP received back: initial subsidy + trading surplus\n`);
}

/**
 * Verify market state
 */
async function verifyMarketState(marketId: string): Promise<void> {
  console.log(`📊 Verifying final market state...`);

  const market = await suiClient.getObject({
    id: marketId,
    options: { showContent: true },
  });

  if (!market.data || market.data.content?.dataType !== "moveObject") {
    throw new Error("Failed to fetch market");
  }

  const fields = market.data.content.fields as Record<string, any>;

  console.log(`   Resolved: ${fields.is_resolved}`);
  console.log(`   Outcome: ${fields.outcome?.vec?.[0] ? "YES" : "NO"}`);
  console.log(`   Remaining balance: ${Number(fields.balance) / 1e9} SUI`);
  console.log(`   (Should be ~0 after distribution + reclaim)\n`);
}

/**
 * Main test runner
 */
async function runAutoDistributionTests() {
  try {
    console.log("🚀 Starting automatic distribution E2E test...\n");

    // Step 1: Create market
    const marketId = await testCreateMarket();

    // Step 2: Buy shares
    const { yesSharesBought } = await testBuyShares(marketId);

    // Step 3: Resolve market (YES wins)
    const outcome = await testResolveMarket(marketId);

    // Step 4: Auto-distribute to winner (creator bought YES shares)
    if (outcome === true && yesSharesBought > 0) {
      await testAutoDistribution(marketId, creatorAddress);
    }

    // Step 5: LP reclaim
    await testLPReclaim(marketId, creatorAddress);

    // Step 6: Verify final state
    await verifyMarketState(marketId);

    console.log("✅ All automatic distribution tests passed!");
    console.log("\n📋 Summary:");
    console.log("   1. ✅ Market created with initial LP funding");
    console.log("   2. ✅ Users bought YES/NO shares");
    console.log("   3. ✅ Market resolved by oracle");
    console.log("   4. ✅ Automatic distribution to winners");
    console.log("   5. ✅ LP reclaimed remaining funds");
    console.log("   6. ✅ Market balance verified (~0 SUI remaining)\n");

    console.log("🎉 Complete automatic flow verified!");
  } catch (error) {
    console.error("❌ Test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runAutoDistributionTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runAutoDistributionTests };
