#!/usr/bin/env ts-node
/**
 * Register Nautilus Enclave Key
 *
 * This script registers the enclave's public key on-chain, which is required
 * before the oracle can resolve markets with attestation verification.
 *
 * Usage:
 *   ts-node scripts/register-nautilus-enclave-key.ts <admin-cap-id>
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import axios from "axios";
import * as dotenv from "dotenv";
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
  const adminCapId = process.argv[2] || process.env.NAUTILUS_ADMIN_CAP_ID;
  const registryId = process.env.NAUTILUS_REGISTRY_ID;
  const packageId = process.env.PACKAGE_ID;
  const proxyUrl = process.env.NAUTILUS_PROXY_URL;
  const rpcUrl = process.env.SUI_RPC_URL || getFullnodeUrl("mainnet");

  if (!adminCapId) {
    console.error("❌ Error: Admin capability ID required");
    console.log("\nUsage:");
    console.log(
      "  ts-node scripts/register-nautilus-enclave-key.ts <admin-cap-id>"
    );
    console.log("\nOr set NAUTILUS_ADMIN_CAP_ID in backend/.env");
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

  if (!proxyUrl) {
    console.error("❌ Error: NAUTILUS_PROXY_URL not set in environment");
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

  console.log("🔐 Registering Nautilus Enclave Key");
  console.log(`   Package: ${packageId}`);
  console.log(`   Registry: ${registryId}`);
  console.log(`   Admin Cap: ${adminCapId}`);
  console.log(`   Proxy: ${proxyUrl}`);
  console.log("");

  // 1. Get attestation from enclave
  try {
    console.log("📡 Fetching attestation from enclave...");
    const response = await axios.get<AttestationDocument>(
      `${proxyUrl}/attestation`
    );
    const attestation = response.data;

    console.log("✅ Attestation received");
    console.log(
      `   Public Key size: ${attestation.public_key.length} bytes (base64)`
    );
    console.log(
      `   Document size: ${attestation.attestation_document.length} bytes (base64)`
    );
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
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    if (
      errorMessage.includes("already registered") ||
      errorMessage.includes("EKeyAlreadyRegistered")
    ) {
      console.log("");
      console.log("ℹ️  Enclave key appears to already be registered");
      console.log("   This is fine - you can proceed with market resolution");
    } else {
      console.error("");
      console.error("❌ Failed to register enclave key");
      console.error(`   ${errorMessage}`);

      if (
        errorMessage.includes("ECONNREFUSED") ||
        errorMessage.includes("timeout")
      ) {
        console.error("");
        console.error("💡 Tip: Make sure your Nautilus proxy is running");
        console.error(`   Expected at: ${proxyUrl}`);
      }

      process.exit(1);
    }
  }
}

main().catch((error) => {
  console.error("❌ Unexpected error:", error);
  process.exit(1);
});
