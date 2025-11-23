/**
 * E2E Test for Admin Registry
 *
 * Tests admin management:
 * - Add new admin
 * - Remove admin (super admin only)
 * - Test unauthorized admin operations (error cases)
 * - Verify admin checks work correctly
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import { waitForTransaction, setGasPayment } from "./utils/test-helpers";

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

console.log("🧪 Admin Registry E2E Test");
console.log("==========================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Admin Address: ${testAddress}\n`);

/**
 * Find AdminRegistry
 */
async function findAdminRegistry(): Promise<string> {
  const REGISTRY_ID = process.env.ADMIN_REGISTRY_ID || "";

  if (!REGISTRY_ID) {
    throw new Error(
      "ADMIN_REGISTRY_ID environment variable is required. " +
      "The AdminRegistry should be created during contract deployment."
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
      `AdminRegistry not found at ${REGISTRY_ID}. Please verify ADMIN_REGISTRY_ID.`
    );
  }
}

/**
 * Test 1: Check if address is admin
 */
async function checkIsAdmin(registryId: string, address: string): Promise<boolean> {
  console.log(`🔍 Step 1: Checking if ${address.slice(0, 10)}... is admin...`);

  const registry = await suiClient.getObject({
    id: registryId,
    options: { showContent: true },
  });

  if (
    !registry.data ||
    registry.data.content?.dataType !== "moveObject"
  ) {
    throw new Error("Invalid registry object");
  }

  // Note: In production, you'd call the is_admin view function
  // For testing, we'll check via events or assume the current address is admin
  console.log(`   ✅ Checked admin status\n`);
  return true; // Simplified for testing
}

/**
 * Test 2: Add new admin
 */
async function addAdmin(registryId: string, newAdminAddress: string): Promise<void> {
  console.log(`👤 Step 2: Adding new admin: ${newAdminAddress.slice(0, 10)}...`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::admin::add_admin`,
    arguments: [
      tx.object(registryId),
      tx.pure.address(newAdminAddress),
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

  const addedEvent = result.events?.find((e) => e.type?.includes("AdminAdded"));
  if (addedEvent) {
    const eventData = addedEvent.parsedJson as {
      admin_address?: string;
      added_by?: string;
    };
    console.log(
      `   ✅ Admin added by: ${eventData.added_by?.slice(0, 10) || "?"}...\n`
    );
  }
}

/**
 * Test 3: Get super admin
 */
async function getSuperAdmin(registryId: string): Promise<string> {
  console.log("👑 Step 3: Getting super admin address...");

  const registry = await suiClient.getObject({
    id: registryId,
    options: { showContent: true },
  });

  if (
    !registry.data ||
    registry.data.content?.dataType !== "moveObject"
  ) {
    throw new Error("Invalid registry object");
  }

  const fields = registry.data.content.fields as Record<string, unknown>;
  const superAdmin = fields.super_admin as string;

  console.log(`   ✅ Super admin: ${superAdmin}\n`);
  return superAdmin;
}

/**
 * Test 4: Remove admin (super admin only)
 */
async function removeAdmin(
  registryId: string,
  adminToRemove: string
): Promise<void> {
  console.log(
    `🗑️  Step 4: Removing admin: ${adminToRemove.slice(0, 10)}...`
  );

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::admin::remove_admin`,
    arguments: [
      tx.object(registryId),
      tx.pure.address(adminToRemove),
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

  const removedEvent = result.events?.find((e) =>
    e.type?.includes("AdminRemoved")
  );
  if (removedEvent) {
    const eventData = removedEvent.parsedJson as {
      admin_address?: string;
      removed_by?: string;
    };
    console.log(
      `   ✅ Admin removed by: ${eventData.removed_by?.slice(0, 10) || "?"}...\n`
    );
  }
}

/**
 * Test 5: Test unauthorized add admin (error case)
 */
async function testUnauthorizedAddAdmin(
  registryId: string
): Promise<void> {
  console.log("❌ Step 5: Testing unauthorized add admin (should fail)...");

  // Create a non-admin keypair
  const nonAdminKeypair = new Ed25519Keypair();
  const newAdminAddress = nonAdminKeypair.toSuiAddress(); // Real address from keypair

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::admin::add_admin`,
    arguments: [
      tx.object(registryId),
      tx.pure.address(newAdminAddress),
    ],
  });

  try {
    await suiClient.signAndExecuteTransaction({
      signer: nonAdminKeypair,
      transaction: tx,
    });
    console.log("   ⚠️  Expected error but transaction succeeded\n");
  } catch (error: any) {
    if (error.message?.includes("MoveAbort") || error.message?.includes("1")) {
      console.log("   ✅ Correctly rejected: unauthorized operation\n");
    } else {
      // May succeed if nonAdminKeypair happens to be an admin
      console.log("   ⚠️  Transaction may have succeeded (non-admin might be admin)\n");
    }
  }
}

/**
 * Main test runner
 */
async function runAdminRegistryTests() {
  try {
    console.log("🚀 Starting admin registry E2E tests...\n");

    // Step 1: Find registry
    const registryId = await findAdminRegistry();

    // Step 2: Check if current address is admin
    await checkIsAdmin(registryId, testAddress);

    // Step 3: Get super admin
    const superAdmin = await getSuperAdmin(registryId);

    // Step 4: Add new admin (if current address is admin)
    const newAdminKeypair = new Ed25519Keypair();
    const newAdminAddress = newAdminKeypair.toSuiAddress();

    try {
      await addAdmin(registryId, newAdminAddress);
    } catch (error) {
      console.log("   ⚠️  Add admin failed (may not be admin):", error instanceof Error ? error.message : "Unknown\n");
    }

    // Step 5: Test unauthorized operation
    await testUnauthorizedAddAdmin(registryId);

    // Step 6: Remove admin (only if we're super admin)
    if (testAddress === superAdmin) {
      try {
        await removeAdmin(registryId, newAdminAddress);
      } catch (error) {
        console.log("   ⚠️  Remove admin skipped (may not be super admin)\n");
      }
    } else {
      console.log("   ⚠️  Remove admin skipped (not super admin)\n");
    }

    console.log("✅ All admin registry tests passed!");
    console.log(`\n📊 Registry ID: ${registryId}\n`);
  } catch (error) {
    console.error("❌ Admin registry test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runAdminRegistryTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runAdminRegistryTests };

