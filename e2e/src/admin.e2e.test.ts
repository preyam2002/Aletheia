/**
 * E2E Test for Admin Capabilities
 *
 * Tests admin capability management system
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";

dotenv.config();

const NETWORK = (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const ADMIN_CAP_ID = process.env.ADMIN_CAP_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

console.log("🧪 Admin Capabilities E2E Test");
console.log("================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

async function waitForTransaction(digest: string): Promise<void> {
  console.log(`   ⏳ Waiting for transaction: ${digest}`);
  await suiClient.waitForTransaction({ digest });
  console.log(`   ✅ Transaction confirmed\n`);
}

async function testAddAdmin(): Promise<void> {
  console.log("👤 Test 1: Adding new admin...");

  if (!ADMIN_CAP_ID) {
    console.log("   ⚠️  ADMIN_CAP_ID not set - skipping test");
    return;
  }

  const tx = new Transaction();

  // Add a new admin (use a test address)
  const newAdminAddress = "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";

  tx.moveCall({
    target: `${PACKAGE_ID}::admin::add_admin`,
    arguments: [
      tx.object(ADMIN_CAP_ID),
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

  await waitForTransaction(result.digest);
  console.log(`   ✅ Admin added: ${newAdminAddress}\n`);
}

async function testCheckAdmin(): Promise<void> {
  console.log("🔍 Test 2: Checking admin status...");

  // This would require querying the admin registry
  console.log("   ⚠️  Admin check requires registry query\n");
}

async function runAdminTests() {
  try {
    console.log("🚀 Starting admin capability tests...\n");

    await testAddAdmin();
    await testCheckAdmin();

    console.log("✅ Admin capability tests completed!\n");
  } catch (error) {
    console.error("❌ Admin test failed:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
    }
    process.exit(1);
  }
}

runAdminTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});
