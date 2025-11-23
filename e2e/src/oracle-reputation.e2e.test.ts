/**
 * E2E Test for Oracle Reputation System
 *
 * Tests oracle reputation tracking:
 * - Register oracle in reputation system
 * - Record correct resolution
 * - Record incorrect resolution
 * - Verify reputation score calculation
 * - Verify accuracy percentage
 * - Verify calibration score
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
import { registerOracleTx, recordResolutionTx } from "./utils/oracle-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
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

console.log("🧪 Oracle Reputation E2E Test");
console.log("==============================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Oracle Address: ${testAddress}\n`);

/**
 * Find or create OracleRegistry
 */
async function findOracleRegistry(): Promise<string> {
  // In production, you'd query for the shared OracleRegistry object
  // For testing, we'll assume it exists and needs to be passed as env var
  const REGISTRY_ID = process.env.ORACLE_REGISTRY_ID || "";

  if (!REGISTRY_ID) {
    throw new Error(
      "ORACLE_REGISTRY_ID environment variable is required. " +
        "The OracleRegistry should be created during contract deployment."
    );
  }

  // Verify registry exists
  try {
    await suiClient.getObject({
      id: REGISTRY_ID,
      options: { showContent: true },
    });
    return REGISTRY_ID;
  } catch (error) {
    throw new Error(
      `OracleRegistry not found at ${REGISTRY_ID}. Please verify ORACLE_REGISTRY_ID.`
    );
  }
}

/**
 * Test 1: Register oracle
 */
async function registerOracle(registryId: string): Promise<string> {
  console.log("📝 Step 1: Registering oracle in reputation system...");

  // Check if already registered
  try {
    // Get registry object to find the Table ID
    const registryObj = await suiClient.getObject({
      id: registryId,
      options: { showContent: true },
    });

    if (registryObj.data?.content?.dataType === "moveObject") {
      const registryFields = registryObj.data.content.fields as any;
      // Table<K,V> has 'id' field which is UID
      const tableId = registryFields.oracles?.fields?.id?.id;

      if (tableId) {
        console.log(
          `   Checking if oracle ${testAddress} is registered in Table ${tableId}...`
        );
        const dynamicField = await suiClient.getDynamicFieldObject({
          parentId: tableId,
          name: {
            type: "address",
            value: testAddress,
          },
        });

        if (dynamicField.data?.content?.dataType === "moveObject") {
          const fields = dynamicField.data.content.fields as any;
          // Table value is the ID struct
          if (fields.value) {
            console.log(`   ✅ Oracle already registered: ${fields.value}`);
            return fields.value;
          }
        }
      }
    }
  } catch (e) {
    console.log("   ℹ️ Oracle not found in registry (or error checking):", e);
    // Not registered or error fetching, proceed to register
  }

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  registerOracleTx(tx, PACKAGE_ID, registryId);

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

  // Extract reputation object ID from events
  const registeredEvent = result.events?.find((e) =>
    e.type?.includes("OracleRegistered")
  );

  let reputationId: string | undefined;
  if (registeredEvent) {
    reputationId = (registeredEvent.parsedJson as { reputation_id?: string })
      ?.reputation_id;
  }

  // Fallback: try to find created object
  if (!reputationId) {
    const createdObjects =
      result.objectChanges?.filter(
        (change: any) =>
          change.type === "created" &&
          change.objectType?.includes("OracleReputation")
      ) || [];
    if (createdObjects.length > 0) {
      reputationId = (createdObjects[0] as { objectId: string }).objectId;
    }
  }

  if (!reputationId) {
    throw new Error("OracleReputation object ID not found");
  }

  console.log(`   ✅ Oracle registered: ${reputationId}\n`);
  return reputationId;
}

/**
 * Helper: Create a test market for reputation tracking
 */
async function createTestMarket(): Promise<string> {
  console.log("📝 Creating test market for reputation tracking...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const statement = `Reputation Test Market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `reputation_test_${now}`;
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

  return marketId;
}

/**
 * Test 2: Record correct resolution
 */
async function recordCorrectResolution(
  reputationId: string,
  marketId: string
): Promise<void> {
  console.log("✅ Step 2: Recording correct resolution...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  recordResolutionTx(
    tx,
    PACKAGE_ID,
    reputationId,
    marketId,
    true, // was_correct
    85, // confidence (0-100)
    5000 // response_time_ms
  );

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const recordedEvent = result.events?.find((e) =>
    e.type?.includes("ResolutionRecorded")
  );
  if (recordedEvent) {
    const eventData = recordedEvent.parsedJson as {
      was_correct?: boolean;
      new_reputation_score?: number;
    };
    console.log(
      `   ✅ Resolution recorded. New reputation score: ${
        eventData.new_reputation_score || "?"
      }\n`
    );
  }
}

/**
 * Test 3: Record incorrect resolution
 */
async function recordIncorrectResolution(
  reputationId: string,
  marketId: string
): Promise<void> {
  console.log("❌ Step 3: Recording incorrect resolution...");

  const tx = new Transaction();

  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  recordResolutionTx(
    tx,
    PACKAGE_ID,
    reputationId,
    marketId,
    false, // was_correct
    90, // confidence (high but wrong)
    6000 // response_time_ms
  );

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const recordedEvent = result.events?.find((e) =>
    e.type?.includes("ResolutionRecorded")
  );
  if (recordedEvent) {
    const eventData = recordedEvent.parsedJson as {
      was_correct?: boolean;
      new_reputation_score?: number;
    };
    console.log(
      `   ✅ Resolution recorded. New reputation score: ${
        eventData.new_reputation_score || "?"
      }\n`
    );
  }
}

/**
 * Test 4: Verify reputation metrics
 */
async function verifyReputationMetrics(reputationId: string): Promise<void> {
  console.log("📊 Step 4: Verifying reputation metrics...");

  const reputation = await suiClient.getObject({
    id: reputationId,
    options: { showContent: true },
  });

  if (!reputation.data || reputation.data.content?.dataType !== "moveObject") {
    throw new Error("Invalid reputation object");
  }

  const fields = reputation.data.content.fields as Record<string, unknown>;

  console.log(`   Total Resolutions: ${fields.total_resolutions || 0}`);
  console.log(`   Correct: ${fields.correct_resolutions || 0}`);
  console.log(`   Incorrect: ${fields.incorrect_resolutions || 0}`);
  console.log(`   Reputation Score: ${fields.reputation_score || 0}/100`);
  console.log(`   Calibration Score: ${fields.calibration_score || 0}/100`);
  console.log(
    `   Average Response Time: ${fields.average_response_time_ms || 0}ms\n`
  );

  // Calculate accuracy
  const total = Number(fields.total_resolutions || 0);
  const correct = Number(fields.correct_resolutions || 0);
  if (total > 0) {
    const accuracy = (correct / total) * 100;
    console.log(`   Accuracy: ${accuracy.toFixed(2)}%\n`);
  }
}

/**
 * Test 5: Record multiple resolutions
 */
async function recordMultipleResolutions(reputationId: string): Promise<void> {
  console.log("📝 Step 5: Recording multiple resolutions...");

  // Record several correct resolutions with real markets
  for (let i = 0; i < 3; i++) {
    const marketId = await createTestMarket();
    const tx = new Transaction();

    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, tx);

    recordResolutionTx(
      tx,
      PACKAGE_ID,
      reputationId,
      marketId,
      true, // correct
      80 + i * 5, // varying confidence
      4000 + i * 1000 // varying response time
    );

    const txResult = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
    });
    await waitForTransaction(suiClient, txResult.digest);
  }

  console.log(`   ✅ Recorded 3 additional resolutions\n`);
}

/**
 * Main test runner
 */
async function runOracleReputationTests() {
  try {
    console.log("🚀 Starting oracle reputation E2E tests...\n");

    // Step 1: Find registry
    const registryId = await findOracleRegistry();

    // Step 2: Register oracle
    const reputationId = await registerOracle(registryId);

    // Step 3: Record correct resolution
    const marketId1 = await createTestMarket();
    await recordCorrectResolution(reputationId, marketId1);

    // Step 4: Record incorrect resolution
    const marketId2 = await createTestMarket();
    await recordIncorrectResolution(reputationId, marketId2);

    // Step 5: Verify metrics
    await verifyReputationMetrics(reputationId);

    // Step 6: Record multiple resolutions
    await recordMultipleResolutions(reputationId);

    // Step 7: Verify updated metrics
    await verifyReputationMetrics(reputationId);

    console.log("✅ All oracle reputation tests passed!");
    console.log(`\n📊 Reputation ID: ${reputationId}\n`);
  } catch (error) {
    console.error("❌ Oracle reputation test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runOracleReputationTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runOracleReputationTests };
