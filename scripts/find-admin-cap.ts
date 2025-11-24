#!/usr/bin/env ts-node
/**
 * Find Nautilus Admin Capability
 * 
 * This script lists objects owned by the oracle account and filters for
 * the Nautilus AdminCapability.
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import * as dotenv from "dotenv";
import * as path from "path";
import { fileURLToPath } from "url";

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../backend/.env") });

async function main() {
  const rpcUrl = process.env.SUI_RPC_URL || getFullnodeUrl("mainnet");
  const packageId = process.env.PACKAGE_ID;
  
  if (!packageId) {
    console.error("❌ Error: PACKAGE_ID not set in environment");
    process.exit(1);
  }

  // Get keypair from environment
  const privateKey = process.env.ORACLE_PRIVATE_KEY;
  if (!privateKey) {
    console.error("❌ Error: ORACLE_PRIVATE_KEY not set in environment");
    process.exit(1);
  }

  const keypair = Ed25519Keypair.fromSecretKey(privateKey);
  const address = keypair.toSuiAddress();
  const client = new SuiClient({ url: rpcUrl });

  console.log(`🔍 Looking for AdminCapability for address: ${address}`);
  console.log(`   Package ID: ${packageId}`);
  
  const adminCapType = `${packageId}::nautilus_oracle::AdminCapability`;
  console.log(`   Target Type: ${adminCapType}`);
  console.log("");

  let hasNextPage = true;
  let nextCursor = null;
  let found = false;

  while (hasNextPage) {
    const objects = await client.getOwnedObjects({
      owner: address,
      options: {
        showType: true,
        showContent: true,
      },
      cursor: nextCursor,
    });

    for (const obj of objects.data) {
      if (obj.data?.type === adminCapType) {
        console.log(`✅ Found AdminCapability!`);
        console.log(`   ID: ${obj.data.objectId}`);
        console.log(`   Type: ${obj.data.type}`);
        console.log("");
        console.log(`👉 Add this to your backend/.env file:`);
        console.log(`NAUTILUS_ADMIN_CAP_ID=${obj.data.objectId}`);
        found = true;
        break;
      }
    }

    if (found) break;

    hasNextPage = objects.hasNextPage;
    nextCursor = objects.nextCursor;
  }

  if (!found) {
    console.log("❌ AdminCapability not found.");
    console.log("   Make sure you deployed the contract with this account.");
  }
}

main().catch((error) => {
  console.error("❌ Unexpected error:", error);
  process.exit(1);
});
