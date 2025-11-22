#!/usr/bin/env npx tsx
/**
 * Script to verify position values using on-chain calculations
 * Queries the actual position values from the contract and compares with frontend calculations
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import dotenv from "dotenv";
import path from "path";

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, "../frontend/.env") });

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";
const MARKET_REGISTRY_ID = process.env.NEXT_PUBLIC_MARKET_REGISTRY_ID || "";
const RPC_URL = process.env.NEXT_PUBLIC_SUI_RPC_URL || getFullnodeUrl("testnet");

if (!PACKAGE_ID) {
  console.error("❌ NEXT_PUBLIC_PACKAGE_ID not set in .env");
  process.exit(1);
}

const client = new SuiClient({ url: RPC_URL });

interface PositionData {
  marketId: string;
  userAddress: string;
  outcomeIndex: number;
  outcomeName: string;
  userShares: number; // in MIST
  approximateValue: number; // shares * (probability / 10000) in MIST
  actualValue: number; // from contract in MIST
  difference: number; // actual - approximate in MIST
  differencePercent: number;
}

async function queryMarketData(marketId: string) {
  try {
    const market = await client.getObject({
      id: marketId,
      options: {
        showContent: true,
        showType: true,
      },
    });

    if (!market.data || !("content" in market.data)) {
      console.error(`❌ Could not fetch market ${marketId}`);
      return null;
    }

    return market.data.content;
  } catch (error) {
    console.error(`Error fetching market ${marketId}:`, error);
    return null;
  }
}

async function callGetPositionValue(
  marketId: string,
  userAddress: string,
  outcomeIndex: number
): Promise<{ beforeFee: number; fee: number; afterFee: number } | null> {
  try {
    // Use devInspect to call the view function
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

    if (response.results && response.results[0]) {
      const result = response.results[0];
      // Results should be (refund_before_fee, fee, refund_after_fee)
      if ("returnValues" in result && result.returnValues) {
        const values = result.returnValues;
        if (values.length >= 3) {
          return {
            beforeFee: parseInt(values[0][0] as string),
            fee: parseInt(values[1][0] as string),
            afterFee: parseInt(values[2][0] as string),
          };
        }
      }
    }

    return null;
  } catch (error) {
    console.error(
      `Error calling calculate_position_refund for ${userAddress} outcome ${outcomeIndex}:`,
      error
    );
    return null;
  }
}

async function analyzeMarket(marketId: string) {
  console.log(`\n📊 Analyzing Market: ${marketId}`);
  console.log("=".repeat(80));

  const marketData = await queryMarketData(marketId);
  if (!marketData) {
    console.error(`Failed to fetch market data`);
    return;
  }

  const fields = (marketData as any).fields;

  // Extract market info
  const outcomeCount = parseInt(fields.outcome_count);
  const outcomes = fields.outcomes
    ? fields.outcomes.fields
      ? fields.outcomes.fields
      : fields.outcomes
    : [];
  const liquidityParam = parseInt(fields.liquidity_param);

  // Extract share counts
  const outcomeShares = fields.outcome_shares;
  let shares: number[] = [];

  if (outcomeShares.fields) {
    // VecMap structure
    const { contents } = outcomeShares.fields;
    shares = contents.map((item: any) => parseInt(item.fields.value));
  } else {
    console.warn("Could not parse outcome_shares");
  }

  console.log(`\n📈 Market Info:`);
  console.log(`  Outcome Count: ${outcomeCount}`);
  console.log(`  Liquidity Parameter (b): ${(liquidityParam / 1_000_000_000).toFixed(6)} SUI`);
  console.log(`  Outcomes: ${outcomes.join(", ")}`);
  console.log(`\n  Share Distribution:`);

  shares.forEach((shareCount, i) => {
    const suiAmount = shareCount / 1_000_000_000;
    const outcomeLabel = outcomes[i] || `Outcome ${i}`;
    console.log(
      `    ${outcomeLabel}: ${shareCount.toLocaleString()} MIST (${suiAmount.toFixed(6)} SUI)`
    );
  });

  // Note: To get actual user positions, you would need to:
  // 1. Query the user_positions table from the contract
  // 2. Or use events to find user positions
  // For now, we'll show the format

  console.log(`\n💡 To verify position values for a specific user:`);
  console.log(`  1. Get user address and outcome index`);
  console.log(`  2. Call calculate_position_refund(market, user, outcome_index)`);
  console.log(
    `  3. Compare: actual_value vs (user_shares * probability / 10000) \n`
  );
}

async function main() {
  console.log(`\n🔍 Position Value Verification Tool`);
  console.log(`=====================================`);
  console.log(`Network: ${RPC_URL}`);
  console.log(`Package ID: ${PACKAGE_ID}`);
  console.log(`Market Registry ID: ${MARKET_REGISTRY_ID}\n`);

  // Check if market ID is provided as argument
  const marketId = process.argv[2];

  if (!marketId) {
    console.log(`Usage: npx tsx scripts/verify-position-values.ts <marketId> [userAddress]`);
    console.log(`\nExample:`);
    console.log(
      `  npx tsx scripts/verify-position-values.ts 0x123abc 0x456def`
    );
    console.log(`\nTo find market IDs, check the Sui Explorer or your database.\n`);

    // Try to fetch from registry
    if (MARKET_REGISTRY_ID) {
      console.log(`Attempting to fetch markets from registry...`);
      try {
        const registry = await client.getObject({
          id: MARKET_REGISTRY_ID,
          options: { showContent: true },
        });

        if (registry.data && "content" in registry.data) {
          console.log(`Found registry, but detailed parsing requires additional setup.`);
          console.log(`Please provide a specific market ID to analyze.\n`);
        }
      } catch (error) {
        console.log(`Could not fetch registry.\n`);
      }
    }
    process.exit(0);
  }

  const userAddress = process.argv[3];

  await analyzeMarket(marketId);

  // If user address provided, try to get their position values
  if (userAddress) {
    console.log(`\n👤 Checking position values for: ${userAddress}`);
    console.log("-".repeat(80));

    const marketData = await queryMarketData(marketId);
    if (marketData) {
      const fields = (marketData as any).fields;
      const outcomeCount = parseInt(fields.outcome_count);
      const outcomes = fields.outcomes
        ? fields.outcomes.fields
          ? fields.outcomes.fields
          : fields.outcomes
        : [];

      console.log(`\nQuerying position values...`);

      for (let i = 0; i < outcomeCount; i++) {
        const outcomeLabel = outcomes[i] || `Outcome ${i}`;
        const result = await callGetPositionValue(marketId, userAddress, i);

        if (result) {
          const beforeFeeSui = result.beforeFee / 1_000_000_000;
          const feeSui = result.fee / 1_000_000_000;
          const afterFeeSui = result.afterFee / 1_000_000_000;

          console.log(`\n  ${outcomeLabel}:`);
          console.log(`    Value (before fee): ${beforeFeeSui.toFixed(6)} SUI`);
          console.log(`    Fee: ${feeSui.toFixed(6)} SUI`);
          console.log(`    Value (after fee): ${afterFeeSui.toFixed(6)} SUI`);
        } else {
          console.log(`  ${outcomeLabel}: Could not fetch value`);
        }
      }
    }
  }

  console.log(`\n✅ Analysis complete!\n`);
}

main().catch(console.error);
