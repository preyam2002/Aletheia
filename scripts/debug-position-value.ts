#!/usr/bin/env npx tsx
/**
 * Debug script to trace position value calculation issues
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { readFileSync, existsSync } from "fs";
import path from "path";

// Read .env file manually - try multiple paths
let SUI_RPC_URL = "https://fullnode.testnet.sui.io:443";
let PACKAGE_ID = "";

const possiblePaths = [
  path.join(process.cwd(), "backend", ".env"),
  path.join(process.cwd(), ".env"),
  "/Users/preyam/repo/Aletheia/backend/.env",
];

for (const envPath of possiblePaths) {
  if (existsSync(envPath)) {
    try {
      const envContent = readFileSync(envPath, "utf-8");
      envContent.split("\n").forEach((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("SUI_RPC_URL=")) {
          SUI_RPC_URL = trimmed.substring("SUI_RPC_URL=".length).trim();
        }
        if (trimmed.startsWith("PACKAGE_ID=")) {
          PACKAGE_ID = trimmed.substring("PACKAGE_ID=".length).trim();
        }
      });
      console.log(`✅ Loaded .env from: ${envPath}`);
      break;
    } catch (error) {
      // continue to next path
    }
  }
}

if (!PACKAGE_ID) {
  console.error("❌ PACKAGE_ID not found in .env files");
  console.error(`   Tried: ${possiblePaths.join(", ")}`);
  process.exit(1);
}

console.log(`🔍 Position Value Debugging Tool`);
console.log(`=====================================`);
console.log(`SUI_RPC_URL: ${SUI_RPC_URL}`);
console.log(`PACKAGE_ID: ${PACKAGE_ID}`);
console.log();

const marketId = process.argv[2];
const userAddress = process.argv[3];
const outcomeIndex = process.argv[4] ? parseInt(process.argv[4]) : 0;

if (!marketId || !userAddress) {
  console.error(`Usage: npx tsx scripts/debug-position-value.ts <marketId> <userAddress> [outcomeIndex]`);
  console.error(`\nExample:`);
  console.error(`  npx tsx scripts/debug-position-value.ts 0x123abc 0x456def 0`);
  process.exit(1);
}

console.log(`Testing: Market=${marketId}`);
console.log(`         User=${userAddress}`);
console.log(`         Outcome=${outcomeIndex}`);
console.log();

async function debugPositionValue() {
  const client = new SuiClient({ url: SUI_RPC_URL });

  // Step 1: Check market exists
  console.log(`📋 Step 1: Fetching market object...`);
  try {
    const market = await client.getObject({
      id: marketId,
      options: { showContent: true },
    });

    if (!market.data) {
      console.error(`❌ Market not found: ${marketId}`);
      return;
    }

    console.log(`✅ Market exists`);
    if ("content" in market.data) {
      const content = market.data.content as any;
      const fields = content.fields;
      console.log(`   Outcome Count: ${fields.outcome_count}`);
      console.log(`   Liquidity Param: ${fields.liquidity_param}`);
      console.log(`   Is Resolved: ${fields.is_resolved || "false"}`);
    }
  } catch (error) {
    console.error(`❌ Error fetching market:`, error);
    return;
  }

  // Step 2: Call devInspect
  console.log(`\n📋 Step 2: Calling calculate_position_refund...`);
  try {
    const response = await client.devInspectTransactionBlock({
      transactionBlock: {
        inputs: [
          {
            kind: "Input",
            type: "object",
            objectId: marketId,
          },
          {
            kind: "Input",
            type: "pure",
            valueType: "address",
            value: userAddress,
          },
          {
            kind: "Input",
            type: "pure",
            valueType: "u64",
            value: outcomeIndex.toString(),
          },
        ],
        transactions: [
          {
            kind: "MoveCall",
            package: PACKAGE_ID,
            module: "lmsr_market",
            function: "calculate_position_refund",
            arguments: [
              { kind: "Input", index: 0 },
              { kind: "Input", index: 1 },
              { kind: "Input", index: 2 },
            ],
            typeArguments: [],
          },
        ],
      },
      sender: userAddress,
    });

    console.log(`✅ devInspect call succeeded`);
    console.log(`\nFull Response:`);
    console.log(JSON.stringify(response, null, 2));

    if (!response.results || !response.results[0]) {
      console.error(`\n❌ No results in response`);
      return;
    }

    const result = response.results[0];
    console.log(`\n📊 Result Details:`);
    console.log(`   Result type: ${typeof result}`);
    console.log(`   Result keys: ${Object.keys(result).join(", ")}`);

    if ("returnValues" in result && result.returnValues) {
      console.log(`   Return values found: ${result.returnValues.length} tuples`);
      result.returnValues.forEach((value: any, i: number) => {
        console.log(`     [${i}]: ${JSON.stringify(value)}`);
      });

      if (result.returnValues.length >= 3) {
        const beforeFee = parseInt(result.returnValues[0][0] as string);
        const fee = parseInt(result.returnValues[1][0] as string);
        const afterFee = parseInt(result.returnValues[2][0] as string);

        console.log(`\n💰 Parsed Values:`);
        console.log(`   Before Fee: ${beforeFee} MIST = ${(beforeFee / 1_000_000_000).toFixed(6)} SUI`);
        console.log(`   Fee: ${fee} MIST = ${(fee / 1_000_000_000).toFixed(6)} SUI`);
        console.log(`   After Fee: ${afterFee} MIST = ${(afterFee / 1_000_000_000).toFixed(6)} SUI`);

        if (afterFee === 0) {
          console.warn(`\n⚠️  WARNING: After-fee value is 0!`);
          console.warn(`   This could mean:`);
          console.warn(`   1. User has no shares of this outcome`);
          console.warn(`   2. User has shares but they're worth less than the fee`);
          console.warn(`   3. Contract function returned error (silent failure)`);
        }
      } else {
        console.error(`\n❌ Expected 3 return values, got ${result.returnValues.length}`);
      }
    } else {
      console.error(`\n❌ No returnValues in result`);
      if ("effects" in result) {
        console.log(`\nEffects:`, result.effects);
      }
      if ("error" in result) {
        console.error(`Error:`, result.error);
      }
    }
  } catch (error) {
    console.error(`❌ Error calling devInspect:`, error);
    if (error instanceof Error) {
      console.error(`   Message: ${error.message}`);
      console.error(`   Stack: ${error.stack}`);
    }
    return;
  }

  // Step 3: Check user's shares directly (if possible)
  console.log(`\n📋 Step 3: Checking user shares...`);
  try {
    // This would require reading the user_positions table, which is complex
    // Instead, we can infer from the result:
    // If the refund is 0, the user likely has 0 shares
    console.log(`   (Can be inferred from refund value above)`);
  } catch (error) {
    console.error(`Note: Cannot directly query user shares`);
  }
}

debugPositionValue().catch(console.error);
