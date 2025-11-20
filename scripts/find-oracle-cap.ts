import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simple env parser
function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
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

const rootEnv = parseEnvFile(path.join(__dirname, "..", ".env"));
const PACKAGE_ID = rootEnv.PACKAGE_ID || process.env.PACKAGE_ID || "0x24380152d4282d171022935a27073b8d290c3b84ed96e42b7661d9f90deba171";
const RPC_URL = rootEnv.SUI_RPC_URL || process.env.SUI_RPC_URL || getFullnodeUrl("testnet");
const suiClient = new SuiClient({ url: RPC_URL });

const oracleType = `${PACKAGE_ID}::lmsr_simple::OracleCapability`;

async function findOracleCapFromPackage() {
  console.log(`🔍 Searching for OracleCapability from package ${PACKAGE_ID}...\n`);
  
  try {
    // Get package info to find the published transaction
    const packageInfo = await suiClient.getObject({
      id: PACKAGE_ID,
      options: { showPreviousTransaction: true },
    });

    if (!packageInfo.data) {
      console.log("❌ Package not found");
      return null;
    }

    const publishedTx = packageInfo.data.previousTransaction;
    console.log(`📦 Package published in transaction: ${publishedTx}\n`);

    // Get the transaction details
    const txDetails = await suiClient.getTransactionBlock({
      digest: publishedTx,
      options: {
        showObjectChanges: true,
        showEffects: true,
        showInput: true,
      },
    });

    console.log("🔎 Searching transaction for OracleCapability...\n");

    // Look for created objects
    if (txDetails.objectChanges) {
      for (const change of txDetails.objectChanges) {
        if (change.type === "created" && "objectType" in change) {
          const objType = change.objectType as string;
          if (objType === oracleType) {
            const objId = "objectId" in change ? (change.objectId as string) : null;
            if (objId) {
              console.log(`✅ Found OracleCapability: ${objId}\n`);
              return objId;
            }
          }
        }
      }
    }

    // Also check effects for created objects
    if (txDetails.effects?.created) {
      for (const created of txDetails.effects.created) {
        try {
          const obj = await suiClient.getObject({
            id: created.reference.objectId,
            options: { showType: true },
          });
          if (obj.data?.type === oracleType) {
            console.log(`✅ Found OracleCapability: ${created.reference.objectId}\n`);
            return created.reference.objectId;
          }
        } catch (e) {
          // Skip if object doesn't exist
        }
      }
    }

    console.log("⚠️  OracleCapability not found in published transaction");
    console.log("   Trying alternative search methods...\n");
  } catch (error: any) {
    console.log(`❌ Error: ${error.message}\n`);
  }

  return null;
}

async function findOracleCapFromAddresses() {
  const addresses: string[] = [];
  
  // Get addresses from env
  const env = { ...rootEnv, ...process.env };
  if (env.SUI_TEST_ADDRESS) addresses.push(env.SUI_TEST_ADDRESS);
  
  if (env.SUI_TEST_PRIVATE_KEY) {
    try {
      const { Ed25519Keypair } = await import("@mysten/sui/keypairs/ed25519");
      const keypair = Ed25519Keypair.fromSecretKey(
        env.SUI_TEST_PRIVATE_KEY.startsWith("suiprivkey")
          ? env.SUI_TEST_PRIVATE_KEY as any
          : Buffer.from(env.SUI_TEST_PRIVATE_KEY, "hex")
      );
      addresses.push(keypair.toSuiAddress());
    } catch (e) {
      // Skip
    }
  }

  console.log(`🔍 Checking ${addresses.length} address(es) for OracleCapability...\n`);

  for (const addr of addresses) {
    if (!addr) continue;
    console.log(`   Checking ${addr.slice(0, 10)}...`);
    
    try {
      let cursor: string | null = null;
      let hasMore = true;

      while (hasMore) {
        const objects = await suiClient.getOwnedObjects({
          owner: addr,
          options: { showType: true },
          cursor,
          limit: 50,
        });

        for (const obj of objects.data) {
          if (obj.data?.type === oracleType) {
            console.log(`   ✅ Found: ${obj.data.objectId}\n`);
            return obj.data.objectId;
          }
        }

        cursor = objects.nextCursor || null;
        hasMore = objects.hasNextPage;
      }
    } catch (error: any) {
      console.log(`   ⚠️  Error: ${error.message}`);
    }
  }

  return null;
}

async function main() {
  console.log("🚀 Finding ORACLE_CAP_ID from Blockchain\n");
  console.log(`   Package ID: ${PACKAGE_ID}`);
  console.log(`   Oracle Type: ${oracleType}\n`);

  // Try finding from package init transaction
  let oracleCapId = await findOracleCapFromPackage();

  // If not found, try searching owned objects
  if (!oracleCapId) {
    oracleCapId = await findOracleCapFromAddresses();
  }

  if (oracleCapId) {
    console.log(`\n✅ ORACLE_CAP_ID: ${oracleCapId}`);
    
    // Update oracle/.env
    const oracleEnvPath = path.join(__dirname, "..", "oracle", ".env");
    if (fs.existsSync(oracleEnvPath)) {
      let content = fs.readFileSync(oracleEnvPath, "utf-8");
      
      // Update or add ORACLE_CAP_ID
      if (content.includes("ORACLE_CAP_ID=")) {
        content = content.replace(/ORACLE_CAP_ID=.*/g, `ORACLE_CAP_ID=${oracleCapId}`);
      } else {
        content += `\nORACLE_CAP_ID=${oracleCapId}\n`;
      }
      
      fs.writeFileSync(oracleEnvPath, content);
      console.log(`\n✅ Updated oracle/.env with ORACLE_CAP_ID`);
    } else {
      console.log(`\n⚠️  oracle/.env not found. Add this line:`);
      console.log(`   ORACLE_CAP_ID=${oracleCapId}`);
    }
  } else {
    console.log("\n❌ Could not find ORACLE_CAP_ID");
    console.log("   Please set it manually in oracle/.env");
  }
}

main().catch(console.error);




