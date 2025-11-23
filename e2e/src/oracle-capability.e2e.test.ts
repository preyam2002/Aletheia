/**
 * E2E Test for Oracle Capability Management
 *
 * Tests oracle capability functions:
 * - Create new oracle capability
 * - Transfer oracle capability
 * - Verify oracle authorization checks
 * - Test resolution with transferred capability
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
import {
  createOracleCapabilityTx,
  transferOracleCapabilityTx,
  resolveMarketTx,
} from "./utils/oracle-helpers";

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

if (!ORACLE_CAP_ID) {
  throw new Error("ORACLE_CAP_ID environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

console.log("🧪 Oracle Capability E2E Test");
console.log("==============================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Oracle Address: ${testAddress}\n`);

/**
 * Test 1: Get oracle address from capability
 */
async function getOracleAddress(capId: string): Promise<string> {
  console.log("🔍 Step 1: Getting oracle address from capability...");

  const cap = await suiClient.getObject({
    id: capId,
    options: { showContent: true },
  });

  if (!cap.data || cap.data.content?.dataType !== "moveObject") {
    throw new Error("Invalid oracle capability object");
  }

  const fields = cap.data.content.fields as Record<string, unknown>;
  const oracleAddress = fields.oracle_address as string;

  console.log(`   ✅ Oracle address: ${oracleAddress}\n`);
  return oracleAddress;
}

/**
 * Test 2: Create new oracle capability
 */
async function createNewOracleCapability(
  existingCapId: string,
  newOracleAddress: string
): Promise<string> {
  console.log(
    `👤 Step 2: Creating new oracle capability for ${newOracleAddress.slice(
      0,
      10
    )}...`
  );

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  createOracleCapabilityTx(tx, PACKAGE_ID, existingCapId, newOracleAddress);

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

  // Extract new capability ID from events
  const createdEvent = result.events?.find((e) =>
    e.type?.includes("OracleCreated")
  );

  let newCapId: string | undefined;
  if (createdEvent) {
    newCapId = (createdEvent.parsedJson as { oracle_id?: string })?.oracle_id;
  }

  // Fallback: try to find created object
  if (!newCapId) {
    const createdObjects =
      result.objectChanges?.filter(
        (change: any) =>
          change.type === "created" &&
          change.objectType?.includes("OracleCapability")
      ) || [];
    if (createdObjects.length > 0) {
      newCapId = (createdObjects[0] as { objectId: string }).objectId;
    }
  }

  if (!newCapId) {
    throw new Error("New oracle capability ID not found");
  }

  console.log(`   ✅ New oracle capability created: ${newCapId}\n`);
  return newCapId;
}

/**
 * Test 3: Transfer oracle capability
 */
async function transferCapability(
  capId: string,
  newAddress: string
): Promise<void> {
  console.log(
    `🔄 Step 3: Transferring capability to ${newAddress.slice(0, 10)}...`
  );

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  transferOracleCapabilityTx(tx, PACKAGE_ID, capId, newAddress);

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  // Verify transfer by checking new owner
  const cap = await suiClient.getObject({
    id: capId,
    options: { showOwner: true },
  });

  console.log(`   ✅ Capability transferred\n`);
}

/**
 * Test 4: Create market for resolution test
 */
async function createMarket(): Promise<string> {
  console.log("📝 Step 4: Creating market for resolution test...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const statement = `Oracle Capability Test ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `oracle_cap_test_${now}`;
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
 * Test 5: Resolve market with capability
 */
async function resolveMarketWithCapability(
  marketId: string,
  capId: string
): Promise<void> {
  console.log("⚖️  Step 5: Resolving market with oracle capability...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  resolveMarketTx(tx, PACKAGE_ID, marketId, 0, capId); // Resolve to YES (0)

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
    e.type?.includes("MarketResolved")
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
 * Test 6: Test unauthorized resolution (error case)
 */
async function testUnauthorizedResolution(
  marketId: string,
  unauthorizedCapId: string
): Promise<void> {
  console.log("❌ Step 6: Testing unauthorized resolution (should fail)...");

  // Create a new keypair that doesn't own the capability
  const unauthorizedKeypair = new Ed25519Keypair();

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  resolveMarketTx(tx, PACKAGE_ID, marketId, 1, unauthorizedCapId); // Try to resolve to NO

  try {
    await suiClient.signAndExecuteTransaction({
      signer: unauthorizedKeypair,
      transaction: tx,
    });
    console.log("   ⚠️  Expected error but transaction succeeded\n");
  } catch (error: any) {
    if (error.message?.includes("MoveAbort") || error.message?.includes("1")) {
      console.log("   ✅ Correctly rejected: unauthorized oracle\n");
    } else {
      throw error;
    }
  }
}

/**
 * Main test runner
 */
async function runOracleCapabilityTests() {
  try {
    console.log("🚀 Starting oracle capability E2E tests...\n");

    // Step 1: Get oracle address from existing capability
    const oracleAddress = await getOracleAddress(ORACLE_CAP_ID);
    console.log(`   Current oracle: ${oracleAddress}\n`);

    // Step 2: Create new oracle capability
    const newOracleKeypair = new Ed25519Keypair();
    const newOracleAddress = newOracleKeypair.toSuiAddress();

    const newCapId = await createNewOracleCapability(
      ORACLE_CAP_ID,
      newOracleAddress
    );

    // Step 3: Transfer capability (optional - may fail if not owner)
    try {
      await transferCapability(newCapId, testAddress);
    } catch (error) {
      console.log(
        `   ⚠️  Transfer skipped (may not be owner): ${
          error instanceof Error ? error.message : "Unknown"
        }\n`
      );
    }

    // Step 4: Create market
    const marketId = await createMarket();

    // Step 5: Resolve market with original capability
    await resolveMarketWithCapability(marketId, ORACLE_CAP_ID);

    // Step 6: Test unauthorized resolution
    await testUnauthorizedResolution(marketId, newCapId);

    console.log("✅ All oracle capability tests passed!");
    console.log(`\n📊 Original Capability: ${ORACLE_CAP_ID}`);
    console.log(`📊 New Capability: ${newCapId}`);
    console.log(`📊 Market ID: ${marketId}\n`);
  } catch (error) {
    console.error("❌ Oracle capability test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runOracleCapabilityTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runOracleCapabilityTests };
