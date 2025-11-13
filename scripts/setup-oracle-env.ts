#!/usr/bin/env ts-node

/**
 * Setup Oracle Environment Variables from Blockchain
 * 
 * This script queries the Sui blockchain to find:
 * - PACKAGE_ID (from published packages)
 * - ORACLE_CAP_ID (from owned OracleCapability objects)
 * 
 * And sets up oracle/.env with all required variables
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simple env file parser
function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const content = fs.readFileSync(filePath, "utf-8");
  const env: Record<string, string> = {};
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const [key, ...valueParts] = trimmed.split("=");
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join("=").trim();
      }
    }
  }
  return env;
}

// Load existing .env files
const rootEnvPath = path.join(__dirname, "..", ".env");
const rootEnv = parseEnvFile(rootEnvPath);

// Merge with process.env
const env = { ...rootEnv, ...process.env };

const NETWORK = (env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const suiClient = new SuiClient({ url: RPC_URL });

// Get addresses to check for OracleCapability
const addresses: string[] = [];
if (env.SUI_TEST_ADDRESS) {
  addresses.push(env.SUI_TEST_ADDRESS);
}
if (env.SUI_TEST_PRIVATE_KEY) {
  try {
    const keypair = Ed25519Keypair.fromSecretKey(
      env.SUI_TEST_PRIVATE_KEY.startsWith("suiprivkey")
        ? env.SUI_TEST_PRIVATE_KEY as any
        : Buffer.from(env.SUI_TEST_PRIVATE_KEY, "hex")
    );
    addresses.push(keypair.toSuiAddress());
  } catch (e) {
    console.log("⚠️  Could not parse SUI_TEST_PRIVATE_KEY");
  }
}
if (env.SUI_TEST_PRIVATE_KEY_2) {
  try {
    const keypair = Ed25519Keypair.fromSecretKey(
      env.SUI_TEST_PRIVATE_KEY_2.startsWith("suiprivkey")
        ? env.SUI_TEST_PRIVATE_KEY_2 as any
        : Buffer.from(env.SUI_TEST_PRIVATE_KEY_2, "hex")
    );
    addresses.push(keypair.toSuiAddress());
  } catch (e) {
    console.log("⚠️  Could not parse SUI_TEST_PRIVATE_KEY_2");
  }
}

async function findPackageId(): Promise<string | null> {
  console.log("🔍 Searching for PACKAGE_ID...");
  
  // First check if it's already set
  if (env.PACKAGE_ID) {
    console.log(`   ✅ Found in environment: ${env.PACKAGE_ID}`);
    return env.PACKAGE_ID;
  }

  // Check frontend .env.local
  const frontendEnvPath = path.join(__dirname, "..", "frontend", ".env.local");
  const frontendEnv = parseEnvFile(frontendEnvPath);
  if (frontendEnv.NEXT_PUBLIC_PACKAGE_ID) {
    console.log(`   ✅ Found in frontend/.env.local: ${frontendEnv.NEXT_PUBLIC_PACKAGE_ID}`);
    return frontendEnv.NEXT_PUBLIC_PACKAGE_ID;
  }

  // Check backend .env
  const backendEnvPath = path.join(__dirname, "..", "backend", ".env");
  const backendEnv = parseEnvFile(backendEnvPath);
  if (backendEnv.PACKAGE_ID) {
    console.log(`   ✅ Found in backend/.env: ${backendEnv.PACKAGE_ID}`);
    return backendEnv.PACKAGE_ID;
  }

  console.log("   ⚠️  Could not find PACKAGE_ID in environment files");
  console.log("   💡 Please set PACKAGE_ID manually or check your deployment output");
  return null;
}

async function findOracleCapId(packageId: string | null): Promise<string | null> {
  console.log("🔍 Searching for ORACLE_CAP_ID...");
  
  // First check if it's already set
  if (env.ORACLE_CAP_ID) {
    console.log(`   ✅ Found in environment: ${env.ORACLE_CAP_ID}`);
    return env.ORACLE_CAP_ID;
  }

  if (!packageId) {
    console.log("   ⚠️  Need PACKAGE_ID to search for OracleCapability");
    return null;
  }

  const oracleType = `${packageId}::lmsr_simple::OracleCapability`;
  console.log(`   📡 Searching for objects of type: ${oracleType}`);

  const oracleCaps: string[] = [];

  // Check all addresses for Oracle Capabilities
  for (const addr of addresses) {
    if (!addr) continue;
    
    console.log(`   🔎 Checking address: ${addr.slice(0, 10)}...`);
    try {
      let cursor: string | null = null;
      let hasMore = true;

      while (hasMore) {
        const objects = await suiClient.getOwnedObjects({
          owner: addr,
          options: { showContent: true, showType: true },
          cursor,
          limit: 50,
        });

        for (const obj of objects.data) {
          if (obj.data?.type === oracleType && !oracleCaps.includes(obj.data.objectId)) {
            oracleCaps.push(obj.data.objectId);
            console.log(`   ✅ Found OracleCapability: ${obj.data.objectId}`);
          }
        }

        cursor = objects.nextCursor || null;
        hasMore = objects.hasNextPage;
      }
    } catch (error: any) {
      console.log(`   ⚠️  Error checking address ${addr}:`, error?.message || error);
    }
  }

  // Also try to find by querying recent transactions that might have created it
  if (oracleCaps.length === 0 && addresses.length > 0) {
    console.log(`   📡 Querying recent transactions for ${addresses[0].slice(0, 10)}...`);
    try {
      // Query for transactions by this address that might have created the OracleCapability
      const txns = await suiClient.queryTransactions({
        filter: { FromAddress: addresses[0] },
        options: { showObjectChanges: true },
        limit: 20,
        order: "descending",
      });

      for (const txn of txns.data) {
        if (txn.objectChanges) {
          for (const change of txn.objectChanges) {
            if (
              change.type === "created" &&
              "objectType" in change &&
              change.objectType === oracleType
            ) {
              const objId = "objectId" in change ? change.objectId : null;
              if (objId && !oracleCaps.includes(objId)) {
                oracleCaps.push(objId);
                console.log(`   ✅ Found OracleCapability in transaction: ${objId}`);
              }
            }
          }
        }
      }
    } catch (error: any) {
      console.log(`   ⚠️  Error querying transactions:`, error?.message || error);
    }
  }

  if (oracleCaps.length > 0) {
    console.log(`   ✅ Found ${oracleCaps.length} OracleCapability object(s)`);
    return oracleCaps[0]; // Return the first one
  }

  console.log("   ⚠️  No OracleCapability found in owned objects");
  console.log("   💡 The OracleCapability was created during contract deployment");
  console.log("   💡 Check your deployment transaction output");
  return null;
}

async function main() {
  console.log("🚀 Setting up Oracle Environment Variables\n");

  // Find PACKAGE_ID
  const packageId = await findPackageId();
  if (!packageId) {
    console.log("\n❌ PACKAGE_ID is required. Please set it manually:");
    console.log("   PACKAGE_ID=0x...");
    process.exit(1);
  }

  // Find ORACLE_CAP_ID
  const oracleCapId = await findOracleCapId(packageId);

  // Prepare environment variables
  const envVars: Record<string, string> = {
    // Required
    PACKAGE_ID: packageId,
    SUI_RPC_URL: RPC_URL,
    SUI_NETWORK: NETWORK,
  };

  if (oracleCapId) {
    envVars.ORACLE_CAP_ID = oracleCapId;
  }

  // Optional but recommended
  if (env.ORACLE_PRIVATE_KEY) {
    envVars.ORACLE_PRIVATE_KEY = env.ORACLE_PRIVATE_KEY;
  } else if (env.SUI_TEST_PRIVATE_KEY) {
    envVars.ORACLE_PRIVATE_KEY = env.SUI_TEST_PRIVATE_KEY;
    console.log("   ℹ️  Using SUI_TEST_PRIVATE_KEY as ORACLE_PRIVATE_KEY");
  }

  if (env.MONGODB_URI) {
    envVars.MONGODB_URI = env.MONGODB_URI;
  } else {
    envVars.MONGODB_URI = "mongodb://localhost:27017/aletheia";
    console.log("   ℹ️  Using default MONGODB_URI (update if needed)");
  }

  if (env.WALRUS_AGGREGATOR) {
    envVars.WALRUS_AGGREGATOR = env.WALRUS_AGGREGATOR;
  } else {
    envVars.WALRUS_AGGREGATOR = "https://walrus-testnet.sui.io";
    console.log("   ℹ️  Using default WALRUS_AGGREGATOR (testnet)");
  }

  if (env.OPENAI_API_KEY) {
    envVars.OPENAI_API_KEY = env.OPENAI_API_KEY;
  }

  // Optional polling intervals
  envVars.POLLING_INTERVAL_MS = env.POLLING_INTERVAL_MS || "5000";
  envVars.AUTO_RESOLUTION_INTERVAL_MS = env.AUTO_RESOLUTION_INTERVAL_MS || "30000";
  envVars.MARKET_RESOLVED_POLLING_INTERVAL_MS = env.MARKET_RESOLVED_POLLING_INTERVAL_MS || "10000";

  // Write to oracle/.env
  const oracleEnvPath = path.join(__dirname, "..", "oracle", ".env");
  const envContent = Object.entries(envVars)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  fs.writeFileSync(oracleEnvPath, `# Oracle Service Environment Variables
# Generated by setup-oracle-env.ts
# ${new Date().toISOString()}

${envContent}
`);

  console.log("\n✅ Environment variables written to oracle/.env");
  console.log("\n📋 Summary:");
  console.log(`   PACKAGE_ID: ${packageId}`);
  if (oracleCapId) {
    console.log(`   ORACLE_CAP_ID: ${oracleCapId}`);
  } else {
    console.log(`   ORACLE_CAP_ID: ⚠️  NOT FOUND - please set manually`);
  }
  console.log(`   SUI_RPC_URL: ${RPC_URL}`);
  console.log(`   SUI_NETWORK: ${NETWORK}`);
  console.log(`   MONGODB_URI: ${envVars.MONGODB_URI}`);
  console.log(`   WALRUS_AGGREGATOR: ${envVars.WALRUS_AGGREGATOR}`);
  console.log(`   ORACLE_PRIVATE_KEY: ${envVars.ORACLE_PRIVATE_KEY ? "✅ SET" : "❌ NOT SET"}`);
  console.log(`   OPENAI_API_KEY: ${envVars.OPENAI_API_KEY ? "✅ SET" : "⚠️  NOT SET"}`);

  if (!oracleCapId) {
    console.log("\n⚠️  WARNING: ORACLE_CAP_ID not found!");
    console.log("   The oracle service requires ORACLE_CAP_ID to function.");
    console.log("   Please set it manually in oracle/.env");
    console.log("   You can find it in your deployment transaction output.");
  }

  if (!envVars.ORACLE_PRIVATE_KEY) {
    console.log("\n⚠️  WARNING: ORACLE_PRIVATE_KEY not set!");
    console.log("   The oracle service requires ORACLE_PRIVATE_KEY to sign transactions.");
    console.log("   Please set it manually in oracle/.env");
  }
}

main().catch((error) => {
  console.error("❌ Error:", error);
  process.exit(1);
});

