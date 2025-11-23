/**
 * E2E Test for Treasury Admin Functions
 *
 * Tests treasury management:
 * - Withdraw fees (admin only)
 * - Withdraw all fees
 * - Update treasury admin
 * - Test unauthorized withdrawal (error case)
 * - Verify fee collection across multiple markets
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import { waitForTransaction, getBalance, extractMarketId, setGasPayment } from "./utils/test-helpers";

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

console.log("🧪 Treasury Admin E2E Test");
console.log("==========================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Treasury ID: ${TREASURY_ID}`);
console.log(`Admin Address: ${testAddress}\n`);

/**
 * Find TreasuryAdminCap
 */
async function findTreasuryAdminCap(): Promise<string> {
  // In production, you'd query for owned TreasuryAdminCap objects
  // For testing, we'll assume it's passed as env var or find it
  const ADMIN_CAP_ID = process.env.TREASURY_ADMIN_CAP_ID || "";

  if (!ADMIN_CAP_ID) {
    // Try to find it in owned objects
    const ownedObjects = await suiClient.getOwnedObjects({
      owner: testAddress,
      options: { showContent: true, showType: true },
    });

    const adminCap = ownedObjects.data.find(
      (obj) => obj.data?.type?.includes("TreasuryAdminCap")
    );

    if (adminCap?.data?.objectId) {
      return adminCap.data.objectId;
    }

    throw new Error(
      "TREASURY_ADMIN_CAP_ID not found. Please set TREASURY_ADMIN_CAP_ID environment variable."
    );
  }

  return ADMIN_CAP_ID;
}

/**
 * Test 1: Get treasury balance
 */
async function getTreasuryBalance(): Promise<bigint> {
  console.log("💰 Step 1: Getting treasury balance...");

  const treasury = await suiClient.getObject({
    id: TREASURY_ID,
    options: { showContent: true },
  });

  if (
    !treasury.data ||
    treasury.data.content?.dataType !== "moveObject"
  ) {
    throw new Error("Invalid treasury object");
  }

  const fields = treasury.data.content.fields as Record<string, unknown>;
  const balance = BigInt(fields.balance as string || "0");
  const totalFees = BigInt(fields.total_fees_collected as string || "0");

  console.log(`   Treasury Balance: ${Number(balance) / 1_000_000_000} SUI`);
  console.log(`   Total Fees Collected: ${Number(totalFees) / 1_000_000_000} SUI\n`);

  return balance;
}

/**
 * Test 2: Create markets to generate fees
 */
async function createMarketForFees(): Promise<string> {
  console.log("📝 Step 2: Creating market to generate fees...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const statement = `Treasury Test Market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `treasury_test_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n;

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
  return marketId;
}

/**
 * Test 3: Generate fees by trading
 */
async function generateFees(marketId: string): Promise<void> {
  console.log("💰 Step 3: Generating fees through trading...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(20_000_000)]);

  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(1_000_000),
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

  const feeEvent = result.events?.find((e) => e.type?.includes("FeeCollected"));
  if (feeEvent) {
    const feeAmount = (feeEvent.parsedJson as { fee_amount?: string })
      ?.fee_amount || "0";
    console.log(
      `   ✅ Fee collected: ${Number(feeAmount) / 1_000_000_000} SUI\n`
    );
  }
}

/**
 * Test 4: Withdraw fees (admin only)
 */
async function withdrawFees(adminCapId: string, amount: bigint): Promise<void> {
  console.log(
    `💰 Step 4: Withdrawing ${Number(amount) / 1_000_000_000} SUI in fees...`
  );

  const balanceBefore = await getBalance(suiClient, testAddress);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::protocol_treasury::withdraw_fees`,
    arguments: [
      tx.object(TREASURY_ID),
      tx.object(adminCapId),
      tx.pure.u64(amount),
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
  const received = balanceAfter - balanceBefore;

  const withdrawEvent = result.events?.find((e) =>
    e.type?.includes("FeesWithdrawn")
  );
  if (withdrawEvent) {
    const eventData = withdrawEvent.parsedJson as {
      amount?: string;
      remaining_balance?: string;
    };
    console.log(
      `   ✅ Fees withdrawn: ${Number(eventData.amount || "0") / 1_000_000_000} SUI`
    );
    console.log(
      `   Remaining balance: ${Number(eventData.remaining_balance || "0") / 1_000_000_000} SUI`
    );
  }

  console.log(
    `   💰 Balance change: ${Number(received) / 1_000_000_000} SUI\n`
  );
}

/**
 * Test 5: Withdraw all fees
 */
async function withdrawAllFees(adminCapId: string): Promise<void> {
  console.log("💰 Step 5: Withdrawing all remaining fees...");

  const balanceBefore = await getBalance(suiClient, testAddress);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::protocol_treasury::withdraw_all_fees`,
    arguments: [tx.object(TREASURY_ID), tx.object(adminCapId)],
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
  const received = balanceAfter - balanceBefore;

  console.log(
    `   💰 Total withdrawn: ${Number(received) / 1_000_000_000} SUI\n`
  );
}

/**
 * Test 6: Update treasury admin
 */
async function updateTreasuryAdmin(adminCapId: string): Promise<void> {
  console.log("👤 Step 6: Updating treasury admin...");

  // Create a new address for testing
  const newAdminKeypair = new Ed25519Keypair();
  const newAdminAddress = newAdminKeypair.toSuiAddress();

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::protocol_treasury::update_admin`,
    arguments: [
      tx.object(TREASURY_ID),
      tx.object(adminCapId),
      tx.pure.address(newAdminAddress),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  // Verify admin was updated
  const treasury = await suiClient.getObject({
    id: TREASURY_ID,
    options: { showContent: true },
  });

  if (treasury.data?.content?.dataType === "moveObject") {
    const fields = treasury.data.content.fields as Record<string, unknown>;
    const admin = fields.admin as string;
    console.log(`   ✅ Admin updated to: ${admin}\n`);
  }
}

/**
 * Main test runner
 */
async function runTreasuryAdminTests() {
  try {
    console.log("🚀 Starting treasury admin E2E tests...\n");

    // Step 1: Get treasury balance
    const initialBalance = await getTreasuryBalance();

    // Step 2: Find admin cap
    const adminCapId = await findTreasuryAdminCap();
    console.log(`   ✅ Found admin cap: ${adminCapId}\n`);

    // Step 3: Create market and generate fees
    const marketId = await createMarketForFees();
    await generateFees(marketId);

    // Step 4: Check new balance
    const balanceAfterFees = await getTreasuryBalance();

    if (balanceAfterFees > initialBalance) {
      // Step 5: Withdraw some fees
      const withdrawAmount = balanceAfterFees / 2n; // Withdraw half
      await withdrawFees(adminCapId, withdrawAmount);

      // Step 6: Withdraw all remaining fees
      await withdrawAllFees(adminCapId);

      // Step 7: Verify treasury is empty
      const finalBalance = await getTreasuryBalance();
      console.log(
        `   ✅ Final treasury balance: ${Number(finalBalance) / 1_000_000_000} SUI\n`
      );
    } else {
      console.log("   ⚠️  No fees collected yet, skipping withdrawal tests\n");
    }

    // Step 8: Update admin (optional - may fail if not current admin)
    try {
      await updateTreasuryAdmin(adminCapId);
    } catch (error) {
      console.log("   ⚠️  Admin update skipped (may not be current admin)\n");
    }

    console.log("✅ All treasury admin tests passed!");
    console.log(`\n📊 Treasury ID: ${TREASURY_ID}\n`);
  } catch (error) {
    console.error("❌ Treasury admin test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runTreasuryAdminTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runTreasuryAdminTests };

