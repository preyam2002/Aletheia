#!/usr/bin/env ts-node
/**
 * Quick Fix: Create Nautilus Attestation Oracle Capability
 *
 * This script creates a new oracle capability with requires_attestation=true
 * which is required for resolve_market_with_attestation to work.
 *
 * Usage:
 *   ts-node scripts/create-nautilus-oracle-cap.ts <existing-oracle-cap-id>
 *
 * Example:
 *   ts-node scripts/create-nautilus-oracle-cap.ts 0x123...
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import * as dotenv from "dotenv";
import * as path from "path";
import { fileURLToPath } from "url";

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../backend/.env") });

async function main() {
  const existingOracleCapId = process.argv[2];
  const registryId = process.env.NAUTILUS_REGISTRY_ID;
  const packageId = process.env.PACKAGE_ID;
  const rpcUrl = process.env.SUI_RPC_URL || getFullnodeUrl("mainnet");

  if (!existingOracleCapId) {
    console.error("❌ Error: Missing existing oracle capability ID");
    console.log("\nUsage:");
    console.log(
      "  ts-node scripts/create-nautilus-oracle-cap.ts <existing-oracle-cap-id>"
    );
    console.log("\nExample:");
    console.log("  ts-node scripts/create-nautilus-oracle-cap.ts 0x123...");
    process.exit(1);
  }

  if (!registryId) {
    console.error("❌ Error: NAUTILUS_REGISTRY_ID not set in environment");
    console.log("   Set it in backend/.env file");
    process.exit(1);
  }

  if (!packageId) {
    console.error("❌ Error: PACKAGE_ID not set in environment");
    console.log("   Set it in backend/.env file");
    process.exit(1);
  }

  // Get keypair from environment
  const privateKey = process.env.ORACLE_PRIVATE_KEY;
  if (!privateKey) {
    console.error("❌ Error: ORACLE_PRIVATE_KEY not set in environment");
    console.log("   Set it in backend/.env file");
    process.exit(1);
  }

  const keypair = Ed25519Keypair.fromSecretKey(privateKey);
  const client = new SuiClient({ url: rpcUrl });
  const oracleAddress = keypair.toSuiAddress();

  console.log("🔐 Creating Nautilus Attestation Oracle Capability");
  console.log(`   Package: ${packageId}`);
  console.log(`   Registry: ${registryId}`);
  console.log(`   Oracle Address: ${oracleAddress}`);
  console.log(`   Existing Cap: ${existingOracleCapId}`);
  console.log("");

  // Verify existing oracle cap exists
  try {
    const existingCap = await client.getObject({
      id: existingOracleCapId,
      options: { showContent: true },
    });

    if (!existingCap.data) {
      throw new Error("Oracle capability not found");
    }

    console.log("✅ Existing oracle capability found");
  } catch (error) {
    console.error(
      `❌ Error: Could not find oracle capability ${existingOracleCapId}`
    );
    console.error(
      `   ${error instanceof Error ? error.message : String(error)}`
    );
    process.exit(1);
  }

  // Create the attestation oracle capability
  const tx = new Transaction();

  tx.moveCall({
    target: `${packageId}::oracle::create_attestation_oracle`,
    arguments: [
      tx.object(existingOracleCapId),
      tx.pure.address(oracleAddress),
      tx.pure.id(registryId),
    ],
  });

  try {
    console.log("📤 Submitting transaction...");
    const result = await client.signAndExecuteTransaction({
      transaction: tx,
      signer: keypair,
      options: {
        showEffects: true,
        showObjectChanges: true,
      },
    });

    if (result.effects?.status?.status !== "success") {
      throw new Error(`Transaction failed: ${result.effects?.status?.error}`);
    }

    // Extract the new oracle capability ID from object changes
    const createdObjects = result.objectChanges?.filter(
      (change): change is Extract<typeof change, { type: "created" }> =>
        change.type === "created" &&
        "objectType" in change &&
        typeof change.objectType === "string" &&
        change.objectType.includes("OracleCapability")
    );

    if (!createdObjects || createdObjects.length === 0) {
      throw new Error(
        "Failed to find created oracle capability in transaction result"
      );
    }

    const newOracleCapId = createdObjects[0].objectId;

    console.log("");
    console.log("✅ Success! Attestation-enabled oracle capability created");
    console.log("");
    console.log("📋 Next Steps:");
    console.log(`   1. Update NAUTILUS_ORACLE_CAP_ID in backend/.env:`);
    console.log(`      NAUTILUS_ORACLE_CAP_ID=${newOracleCapId}`);
    console.log("");
    console.log(`   2. Restart your backend service`);
    console.log("");
    console.log(`   Transaction: ${result.digest}`);
    console.log(`   New Oracle Cap ID: ${newOracleCapId}`);
  } catch (error) {
    console.error("");
    console.error("❌ Failed to create attestation oracle capability");
    console.error(
      `   ${error instanceof Error ? error.message : String(error)}`
    );
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("❌ Unexpected error:", error);
  process.exit(1);
});
