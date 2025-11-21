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
const PACKAGE_ID = rootEnv.PACKAGE_ID || process.env.PACKAGE_ID || "";
const RPC_URL = rootEnv.SUI_RPC_URL || process.env.SUI_RPC_URL || getFullnodeUrl("testnet");
const suiClient = new SuiClient({ url: RPC_URL });

const treasuryType = `${PACKAGE_ID}::protocol_treasury::ProtocolTreasury`;

async function findTreasuryFromPackage() {
  if (!PACKAGE_ID) {
    console.log("❌ PACKAGE_ID not set in .env");
    return null;
  }

  console.log(`🔍 Searching for ProtocolTreasury from package ${PACKAGE_ID}...\n`);
  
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

    console.log("🔎 Searching transaction for ProtocolTreasury...\n");

    // Collect all object IDs to check
    const allObjectIds: string[] = [];
    
    // Look for shared objects (treasury is shared)
    if (txDetails.objectChanges) {
      console.log(`   Found ${txDetails.objectChanges.length} object changes`);
      for (const change of txDetails.objectChanges) {
        // Log all shared objects for debugging
        if (change.type === "shared") {
          const objType = "objectType" in change ? (change.objectType as string) : "unknown";
          const objId = "objectId" in change ? (change.objectId as string) : null;
          console.log(`   Found shared object: ${objId} (${objType})`);
          
          if (objId) {
            allObjectIds.push(objId);
          }
          
          if (objType === treasuryType || objType.includes("ProtocolTreasury") || objType.includes("Treasury")) {
            if (objId) {
              console.log(`✅ Found ProtocolTreasury: ${objId}\n`);
              return objId;
            }
          }
        }
        // Also check created objects
        if (change.type === "created" && "objectType" in change) {
          const objType = change.objectType as string;
          const objId = "objectId" in change ? (change.objectId as string) : null;
          console.log(`   Found created object: ${objId} (${objType})`);
          if (objId) {
            allObjectIds.push(objId);
          }
          if (objType === treasuryType || objType.includes("ProtocolTreasury") || objType.includes("Treasury")) {
            if (objId) {
              console.log(`✅ Found ProtocolTreasury: ${objId}\n`);
              return objId;
            }
          }
        }
        // Check published (for package)
        if (change.type === "published") {
          console.log(`   Found published package`);
        }
      }
    } else {
      console.log("   No objectChanges found in transaction");
    }
    
    // Now check each object individually to see if it's the treasury
    console.log(`\n   Checking ${allObjectIds.length} objects individually...`);
    for (const objId of allObjectIds) {
      try {
        const obj = await suiClient.getObject({
          id: objId,
          options: { showType: true, showOwner: true },
        });
        
        const objType = obj.data?.type || "";
        if (objType.includes("ProtocolTreasury")) {
          console.log(`✅ Found ProtocolTreasury by type check: ${objId}\n`);
          return objId;
        }
      } catch (e) {
        // Skip if object doesn't exist
      }
    }

    // Also check effects for shared objects
    if (txDetails.effects?.created) {
      console.log(`   Checking ${txDetails.effects.created.length} created objects in effects...`);
      for (const created of txDetails.effects.created) {
        try {
          const objId = created.reference?.objectId;
          if (!objId) continue;
          
          const obj = await suiClient.getObject({
            id: objId,
            options: { showType: true, showOwner: true },
          });
          
          const owner = obj.data?.owner;
          const isShared = owner && typeof owner === 'object' && 'Shared' in owner;
          
          if (isShared) {
            console.log(`   Found shared object in effects: ${objId} (${obj.data?.type})`);
          }
          
          if (obj.data?.type === treasuryType || obj.data?.type?.includes("ProtocolTreasury")) {
            console.log(`✅ Found ProtocolTreasury: ${objId}\n`);
            return objId;
          }
        } catch (e) {
          // Skip if object doesn't exist
        }
      }
    }
    
    // Check mutated objects (sometimes shared objects appear as mutated)
    if (txDetails.objectChanges) {
      for (const change of txDetails.objectChanges) {
        if (change.type === "mutated") {
          const objType = "objectType" in change ? (change.objectType as string) : "unknown";
          const objId = "objectId" in change ? (change.objectId as string) : null;
          if (objType === treasuryType || objType.includes("ProtocolTreasury")) {
            if (objId) {
              console.log(`✅ Found ProtocolTreasury (mutated): ${objId}\n`);
              return objId;
            }
          }
        }
      }
    }

    console.log("⚠️  ProtocolTreasury not found in published transaction");
    console.log("   Trying alternative search methods...\n");
  } catch (error: any) {
    console.log(`❌ Error: ${error.message}\n`);
  }

  return null;
}

async function findTreasuryFromSharedObjects() {
  if (!PACKAGE_ID) {
    return null;
  }

  console.log(`🔍 Searching for shared ProtocolTreasury objects...\n`);

  try {
    // Query for shared objects of the treasury type
    // Note: Sui doesn't have a direct API to query by type for shared objects,
    // so we'll need to use the package's published transaction
    
    // Alternative: Try to get all objects from the package's init transaction
    const packageInfo = await suiClient.getObject({
      id: PACKAGE_ID,
      options: { showPreviousTransaction: true },
    });

    if (packageInfo.data?.previousTransaction) {
      const txDetails = await suiClient.getTransactionBlock({
        digest: packageInfo.data.previousTransaction,
        options: {
          showObjectChanges: true,
        },
      });

      // Look for all shared objects
      if (txDetails.objectChanges) {
        for (const change of txDetails.objectChanges) {
          if (change.type === "shared") {
            const objId = "objectId" in change ? (change.objectId as string) : null;
            if (objId) {
              try {
                const obj = await suiClient.getObject({
                  id: objId,
                  options: { showType: true },
                });
                if (obj.data?.type === treasuryType || obj.data?.type?.includes("ProtocolTreasury")) {
                  console.log(`✅ Found ProtocolTreasury: ${objId}\n`);
                  return objId;
                }
              } catch (e) {
                // Skip
              }
            }
          }
        }
      }
    }
  } catch (error: any) {
    console.log(`   ⚠️  Error: ${error.message}`);
  }

  return null;
}

async function main() {
  console.log("🚀 Finding TREASURY_ID from Blockchain\n");
  console.log(`   Package ID: ${PACKAGE_ID || "NOT SET"}`);
  console.log(`   Treasury Type: ${treasuryType}\n`);

  if (!PACKAGE_ID) {
    console.log("❌ PACKAGE_ID not set. Please set it in .env file first.");
    process.exit(1);
  }

  // Try finding from package init transaction
  let treasuryId = await findTreasuryFromPackage();

  // If not found, try searching shared objects
  if (!treasuryId) {
    treasuryId = await findTreasuryFromSharedObjects();
  }

  if (treasuryId) {
    console.log(`\n✅ TREASURY_ID: ${treasuryId}`);
    
    // Update frontend/.env.local
    const frontendEnvPath = path.join(__dirname, "..", "frontend", ".env.local");
    if (fs.existsSync(frontendEnvPath)) {
      let content = fs.readFileSync(frontendEnvPath, "utf-8");
      
      // Update or add NEXT_PUBLIC_TREASURY_ID
      if (content.includes("NEXT_PUBLIC_TREASURY_ID=")) {
        content = content.replace(/NEXT_PUBLIC_TREASURY_ID=.*/g, `NEXT_PUBLIC_TREASURY_ID=${treasuryId}`);
      } else {
        content += `\nNEXT_PUBLIC_TREASURY_ID=${treasuryId}\n`;
      }
      
      fs.writeFileSync(frontendEnvPath, content);
      console.log(`\n✅ Updated frontend/.env.local with NEXT_PUBLIC_TREASURY_ID`);
    } else {
      console.log(`\n⚠️  frontend/.env.local not found. Add this line:`);
      console.log(`   NEXT_PUBLIC_TREASURY_ID=${treasuryId}`);
    }

    // Also update root .env for reference
    const rootEnvPath = path.join(__dirname, "..", ".env");
    if (fs.existsSync(rootEnvPath)) {
      let content = fs.readFileSync(rootEnvPath, "utf-8");
      if (content.includes("TREASURY_ID=")) {
        content = content.replace(/TREASURY_ID=.*/g, `TREASURY_ID=${treasuryId}`);
      } else {
        content += `\nTREASURY_ID=${treasuryId}\n`;
      }
      fs.writeFileSync(rootEnvPath, content);
      console.log(`✅ Updated root .env with TREASURY_ID`);
    }
  } else {
    console.log("\n❌ Could not find TREASURY_ID");
    console.log("   Please set it manually in frontend/.env.local:");
    console.log("   NEXT_PUBLIC_TREASURY_ID=<treasury-object-id>");
    console.log("\n   To find it manually:");
    console.log("   1. Check the deployment transaction output");
    console.log("   2. Look for shared objects of type ProtocolTreasury");
    console.log("   3. Use: sui client transaction <tx-digest> --json | grep ProtocolTreasury");
  }
}

main().catch(console.error);

