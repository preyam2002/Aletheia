import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { fromHex } from "@mysten/sui/utils";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import * as dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const PACKAGE_ID = process.env.PACKAGE_ID || "";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl("testnet");
const PRIVATE_KEY = process.env.SUI_TEST_PRIVATE_KEY || process.env.SUI_PRIVATE_KEY || "";

const suiClient = new SuiClient({ url: RPC_URL });

async function createKeypair(): Promise<Ed25519Keypair> {
  if (!PRIVATE_KEY) {
    throw new Error("SUI_TEST_PRIVATE_KEY or SUI_PRIVATE_KEY not set in .env");
  }

  if (PRIVATE_KEY.startsWith("suiprivkey")) {
    const { bech32 } = await import("@scure/base");
    const base32Part = PRIVATE_KEY.substring("suiprivkey1".length);
    const fullBech32 = ("suiprivkey1" + base32Part) as `${string}1${string}`;
    const decoded = bech32.decode(fullBech32);
    const secretKeyBytes =
      (decoded as { data?: Uint8Array }).data?.slice(1, 33) ||
      new Uint8Array(decoded.words).slice(1, 33);
    return Ed25519Keypair.fromSecretKey(secretKeyBytes);
  } else {
    return Ed25519Keypair.fromSecretKey(fromHex(PRIVATE_KEY));
  }
}

async function findExistingTreasury(): Promise<string | null> {
  if (!PACKAGE_ID) {
    console.log("❌ PACKAGE_ID not set");
    return null;
  }

  console.log("🔍 Searching for existing ProtocolTreasury...\n");

  try {
    // Get package info
    const packageInfo = await suiClient.getObject({
      id: PACKAGE_ID,
      options: { showPreviousTransaction: true },
    });

    if (!packageInfo.data?.previousTransaction) {
      return null;
    }

    const txDigest = packageInfo.data.previousTransaction;
    console.log(`📦 Checking package deployment transaction: ${txDigest}\n`);

    // Get transaction with all details
    const txDetails = await suiClient.getTransactionBlock({
      digest: txDigest,
      options: {
        showObjectChanges: true,
        showEffects: true,
        showEvents: true,
      },
    });

    // Check all created objects
    const allCreated: string[] = [];
    
    if (txDetails.objectChanges) {
      for (const change of txDetails.objectChanges) {
        if (change.type === "created" || change.type === "shared") {
          const objId = "objectId" in change ? (change.objectId as string) : null;
          if (objId) {
            allCreated.push(objId);
          }
        }
      }
    }

    if (txDetails.effects?.created) {
      for (const created of txDetails.effects.created) {
        if (created.reference?.objectId) {
          allCreated.push(created.reference.objectId);
        }
      }
    }

    // Check each object to see if it's the treasury
    for (const objId of allCreated) {
      try {
        const obj = await suiClient.getObject({
          id: objId,
          options: { showType: true, showOwner: true },
        });

        const objType = obj.data?.type || "";
        if (objType.includes("ProtocolTreasury")) {
          console.log(`✅ Found existing ProtocolTreasury: ${objId}\n`);
          return objId;
        }
      } catch (e) {
        // Skip if object doesn't exist or can't be accessed
      }
    }
  } catch (error: any) {
    console.log(`⚠️  Error searching: ${error.message}\n`);
  }

  return null;
}

async function main() {
  console.log("🚀 ProtocolTreasury Setup\n");
  console.log(`   Package ID: ${PACKAGE_ID || "NOT SET"}\n`);

  if (!PACKAGE_ID) {
    console.log("❌ PACKAGE_ID not set. Please set it in .env file first.");
    process.exit(1);
  }

  // First, try to find existing treasury
  let treasuryId = await findExistingTreasury();

  if (!treasuryId) {
    console.log("⚠️  ProtocolTreasury not found in deployment transaction.");
    console.log("   This means the init() function may not have run, or the treasury");
    console.log("   was created in a different transaction.\n");
    console.log("   Please check:");
    console.log("   1. The deployment transaction output");
    console.log("   2. Sui Explorer for the package deployment");
    console.log("   3. Any follow-up transactions after deployment\n");
    console.log("   If you have the treasury ID, you can set it manually:");
    console.log("   NEXT_PUBLIC_TREASURY_ID=<treasury-id>\n");
    process.exit(1);
  }

  // Update frontend/.env.local
  const frontendEnvPath = path.join(__dirname, "..", "frontend", ".env.local");
  if (fs.existsSync(frontendEnvPath)) {
    let content = fs.readFileSync(frontendEnvPath, "utf-8");
    
    if (content.includes("NEXT_PUBLIC_TREASURY_ID=")) {
      content = content.replace(/NEXT_PUBLIC_TREASURY_ID=.*/g, `NEXT_PUBLIC_TREASURY_ID=${treasuryId}`);
    } else {
      content += `\nNEXT_PUBLIC_TREASURY_ID=${treasuryId}\n`;
    }
    
    fs.writeFileSync(frontendEnvPath, content);
    console.log(`✅ Updated frontend/.env.local with NEXT_PUBLIC_TREASURY_ID=${treasuryId}`);
  } else {
    // Create the file
    fs.writeFileSync(frontendEnvPath, `NEXT_PUBLIC_TREASURY_ID=${treasuryId}\n`);
    console.log(`✅ Created frontend/.env.local with NEXT_PUBLIC_TREASURY_ID=${treasuryId}`);
  }

  // Also update root .env
  const rootEnvPath = path.join(__dirname, "..", ".env");
  if (fs.existsSync(rootEnvPath)) {
    let content = fs.readFileSync(rootEnvPath, "utf-8");
    if (content.includes("TREASURY_ID=")) {
      content = content.replace(/TREASURY_ID=.*/g, `TREASURY_ID=${treasuryId}`);
    } else {
      content += `\nTREASURY_ID=${treasuryId}\n`;
    }
    fs.writeFileSync(rootEnvPath, content);
    console.log(`✅ Updated root .env with TREASURY_ID=${treasuryId}`);
  }

  console.log(`\n✅ Treasury ID configured: ${treasuryId}`);
  console.log(`\n⚠️  IMPORTANT: Restart your Next.js dev server for the changes to take effect!`);
  console.log(`   Run: cd frontend && npm run dev`);
}

main().catch(console.error);




