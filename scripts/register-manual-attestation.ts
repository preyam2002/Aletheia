#!/usr/bin/env ts-node
/**
 * Register Nautilus Enclave Key (Manual)
 * 
 * This script registers the enclave's public key on-chain using a manually
 * provided attestation JSON file. This is useful when the script cannot
 * directly access the enclave (e.g., running locally while enclave is on EC2).
 * 
 * Usage:
 *   ts-node scripts/register-manual-attestation.ts <path-to-attestation.json>
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../backend/.env") });

interface AttestationDocument {
  attestation_document: string; // Base64 encoded
  public_key: string; // Base64 encoded
  timestamp: number;
}

async function main() {
  const attestationPath = process.argv[2];
  
  if (!attestationPath) {
    console.error("❌ Error: Path to attestation JSON file required");
    console.log("\nUsage:");
    console.log(
      "  ts-node scripts/register-manual-attestation.ts <path-to-attestation.json>"
    );
    process.exit(1);
  }

  // Configuration
  const adminCapId = process.env.NAUTILUS_ADMIN_CAP_ID;
  const registryId = process.env.NAUTILUS_REGISTRY_ID;
  const packageId = process.env.PACKAGE_ID;
  const rpcUrl = process.env.SUI_RPC_URL || getFullnodeUrl("mainnet");

  if (!adminCapId) {
    console.error("❌ Error: NAUTILUS_ADMIN_CAP_ID not set in environment");
    process.exit(1);
  }

  if (!registryId) {
    console.error("❌ Error: NAUTILUS_REGISTRY_ID not set in environment");
    process.exit(1);
  }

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
  const client = new SuiClient({ url: rpcUrl });

  console.log("🔐 Registering Nautilus Enclave Key (Manual Mode)");
  console.log(`   Package: ${packageId}`);
  console.log(`   Registry: ${registryId}`);
  console.log(`   Admin Cap: ${adminCapId}`);
  console.log(`   Input File: ${attestationPath}`);
  console.log("");

  // 1. Read attestation from file
  let attestation: AttestationDocument;
  try {
    const fileContent = fs.readFileSync(attestationPath, "utf-8");
    attestation = JSON.parse(fileContent);
    
    if (!attestation.attestation_document || !attestation.public_key) {
      throw new Error("Invalid attestation JSON: missing required fields");
    }
  } catch (error: any) {
    console.error(`❌ Failed to read attestation file: ${error.message}`);
    process.exit(1);
  }

  console.log("✅ Attestation loaded");
  console.log(`   Public Key size: ${attestation.public_key.length} bytes (base64)`);
  console.log(`   Document size: ${attestation.attestation_document.length} bytes (base64)`);
  console.log("");

  // 2. Convert to byte arrays
  const publicKeyBytes = Array.from(
    Buffer.from(attestation.public_key, "base64")
  );
  const attestationBytes = Array.from(
    Buffer.from(attestation.attestation_document, "base64")
  );

  // 3. Register on-chain
  const tx = new Transaction();

  tx.moveCall({
    target: `${packageId}::nautilus_oracle::register_enclave_key`,
    arguments: [
      tx.object(registryId),
      tx.pure.vector("u8", publicKeyBytes),
      tx.pure.vector("u8", attestationBytes),
      tx.object(adminCapId),
    ],
  });

  console.log("📤 Submitting registration transaction...");
  try {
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

    console.log("");
    console.log("✅ Success! Enclave key registered on-chain");
    console.log(`   Transaction: ${result.digest}`);
    console.log("");
    console.log("🎉 Your Nautilus oracle is now ready to resolve markets!");
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    
    if (errorMessage.includes("already registered") || 
        errorMessage.includes("EKeyAlreadyRegistered")) {
      console.log("");
      console.log("ℹ️  Enclave key appears to already be registered");
      console.log("   This is fine - you can proceed with market resolution");
    } else {
      console.error("");
      console.error("❌ Failed to register enclave key");
      console.error(`   ${errorMessage}`);
      process.exit(1);
    }
  }
}

main().catch((error) => {
  console.error("❌ Unexpected error:", error);
  process.exit(1);
});
