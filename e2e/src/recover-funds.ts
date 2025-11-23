/**
 * Fund Recovery Script for LMSR Markets
 * 
 * This script helps recover funds from LMSR markets:
 * 1. Checks market state and balance
 * 2. Checks if you have any shares to redeem
 * 3. Resolves market if past resolve_time
 * 4. Redeems any winning shares you have
 * 
 * IMPORTANT LIMITATION:
 * - If you're the market creator and didn't buy any shares, your initial funding
 *   cannot be recovered with the current contract design. This is a known limitation.
 * - Only funds from redeemed winning shares can be recovered.
 * 
 * Usage:
 *   MARKET_ID=0x... ORACLE_CAP_ID=0x... npm run recover-funds
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import { fromHex } from "@mysten/sui/utils";
import dotenv from "dotenv";
import { setGasPayment } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const MARKET_ID = process.env.MARKET_ID || "";
const ORACLE_CAP_ID = process.env.ORACLE_CAP_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!MARKET_ID) {
  throw new Error("MARKET_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error(
    "SUI_TEST_PRIVATE_KEY environment variable is required (hex format)"
  );
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(
  fromHex(process.env.SUI_TEST_PRIVATE_KEY)
);
const userAddress = keypair.toSuiAddress();

interface MarketState {
  id: string;
  statement: string;
  creator: string;
  created_at: number;
  close_time: number;
  resolve_time: number;
  liquidity_param: number;
  q_yes: number;
  q_no: number;
  balance: string;
  initial_cost: number;
  is_resolved: boolean;
  outcome?: boolean;
}

/**
 * Get market object from blockchain
 */
async function getMarket(marketId: string): Promise<MarketState> {
  const market = await suiClient.getObject({
    id: marketId,
    options: { showContent: true, showType: true },
  });

  if (!market.data || market.data.content?.dataType !== "moveObject") {
    throw new Error("Invalid market object");
  }

  const fields = market.data.content.fields as Record<string, unknown>;

  // Balance field can be either a number (when serialized) or an object with value field
  // Note: Sui tables (yes_shares, no_shares) are not directly queryable via getObject
  // We'll discover if the user has shares when attempting to redeem
  let balanceValue = "0";
  if (typeof fields.balance === "number" || typeof fields.balance === "string") {
    balanceValue = String(fields.balance);
  } else if (fields.balance && typeof fields.balance === "object") {
    const balanceObj = fields.balance as { fields?: { value?: string | number } } | { value?: string | number };
    balanceValue = String(
      ("fields" in balanceObj && balanceObj.fields?.value) ||
      ("value" in balanceObj && balanceObj.value) ||
      0
    );
  }

  return {
    id: marketId,
    statement: fields.statement as string,
    creator: fields.creator as string,
    created_at: Number(fields.created_at || 0),
    close_time: Number(fields.close_time || 0),
    resolve_time: Number(fields.resolve_time || 0),
    liquidity_param: Number(fields.liquidity_param || 0),
    q_yes: Number(fields.q_yes || 0),
    q_no: Number(fields.q_no || 0),
    balance: balanceValue,
    initial_cost: Number(fields.initial_cost || 0),
    is_resolved: fields.is_resolved as boolean,
    outcome: fields.outcome as boolean | undefined,
  };
}

/**
 * Wait for transaction
 */
async function waitForTransaction(digest: string): Promise<void> {
  console.log(`   ⏳ Waiting for transaction: ${digest}`);
  await suiClient.waitForTransaction({ digest });
  console.log(`   ✅ Transaction confirmed\n`);
}

/**
 * Request market resolution
 */
async function requestResolution(marketId: string): Promise<void> {
  console.log("📢 Requesting market resolution...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
    arguments: [
      tx.object(marketId),
      tx.object(CLOCK_OBJECT_ID), // Clock object
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(result.digest);
  console.log(`   ✅ Resolution requested`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );
}

/**
 * Resolve market (requires oracle capability)
 */
async function resolveMarket(marketId: string, outcome: boolean): Promise<void> {
  if (!ORACLE_CAP_ID) {
    throw new Error(
      "ORACLE_CAP_ID is required to resolve markets. Set it in .env file."
    );
  }

  console.log(`⚖️  Resolving market as: ${outcome ? "YES" : "NO"}...`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::resolve_binary_market`,
    arguments: [
      tx.object(marketId),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.bool(outcome),
      tx.object(ORACLE_CAP_ID),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(result.digest);
  console.log(`   ✅ Market resolved to: ${outcome ? "YES" : "NO"}`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );
}

/**
 * Try to redeem shares
 */
async function tryRedeem(marketId: string): Promise<boolean> {
  console.log("💰 Attempting to redeem shares...");

  try {
    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::redeem`,
      arguments: [tx.object(marketId)],
    });

    const result = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showEvents: true,
        showBalanceChanges: true,
      },
    });

    await waitForTransaction(result.digest);

    // Check balance changes
    const balanceChange = result.balanceChanges?.find(
      (change) => change.owner === userAddress
    );

    if (balanceChange && Number(balanceChange.amount) > 0) {
      console.log(
        `   ✅ Successfully redeemed: ${
          Number(balanceChange.amount) / 1_000_000_000
        } SUI`
      );
      console.log(
        `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
      );
      return true;
    } else {
      console.log(`   ⚠️  No balance change - you may not have winning shares\n`);
      return false;
    }
  } catch (error: any) {
    if (error.message?.includes("NotWinner") || error.message?.includes("5")) {
      console.log(`   ❌ You don't have any winning shares to redeem\n`);
      return false;
    }
    throw error;
  }
}

/**
 * Main recovery function
 */
async function recoverFunds() {
  try {
    console.log("🔍 Fund Recovery Tool for LMSR Markets");
    console.log("=====================================\n");
    console.log(`Network: ${NETWORK}`);
    console.log(`Market ID: ${MARKET_ID}`);
    console.log(`Your Address: ${userAddress}\n`);

    // Step 1: Get market state
    console.log("📊 Step 1: Checking market state...");
    const market = await getMarket(MARKET_ID);

    const balanceSui = Number(market.balance) / 1_000_000_000;
    const initialCostSui = market.initial_cost / 1_000_000_000;

    console.log(`   Statement: ${market.statement}`);
    console.log(`   Creator: ${market.creator}`);
    console.log(`   Is Resolved: ${market.is_resolved}`);
    console.log(`   Outcome: ${market.outcome !== undefined ? (market.outcome ? "YES" : "NO") : "Not set"}`);
    console.log(`   Total Balance: ${balanceSui} SUI`);
    console.log(`   Initial Cost: ${initialCostSui} SUI`);
    console.log(`   YES Shares Sold: ${market.q_yes}`);
    console.log(`   NO Shares Sold: ${market.q_no}`);
    console.log(
      `   Close Time: ${new Date(market.close_time).toISOString()}`
    );
    console.log(
      `   Resolve Time: ${new Date(market.resolve_time).toISOString()}`
    );

    const now = Date.now();
    const isPastResolveTime = now >= market.resolve_time;
    const isPastCloseTime = now >= market.close_time;

    console.log(`\n   ⏰ Current Time: ${new Date(now).toISOString()}`);
    console.log(`   ${isPastCloseTime ? "✅" : "❌"} Market is ${isPastCloseTime ? "closed" : "open"}`);
    console.log(`   ${isPastResolveTime ? "✅" : "❌"} Resolve time ${isPastResolveTime ? "has passed" : "not yet reached"}\n`);

    // Step 2: Check if market is resolved
    if (!market.is_resolved) {
      if (!isPastResolveTime) {
        console.log("❌ Market cannot be resolved yet - resolve time has not passed");
        console.log(`   Wait until: ${new Date(market.resolve_time).toISOString()}\n`);
        return;
      }

      // Step 3: Request resolution
      console.log("📢 Step 2: Requesting resolution...");
      await requestResolution(MARKET_ID);

      // Step 4: Resolve market (if we have oracle capability)
      if (ORACLE_CAP_ID) {
        console.log("⚖️  Step 3: Resolving market...");
        // You need to decide the outcome - for now, we'll use YES as default
        // In practice, you'd use an oracle to determine the actual outcome
        console.log("   ⚠️  WARNING: You need to determine the correct outcome!");
        console.log("   For testing, resolving as YES. Change this in the code if needed.\n");
        
        await resolveMarket(MARKET_ID, true); // Change to false if NO is the correct outcome
      } else {
        console.log("   ⚠️  ORACLE_CAP_ID not set - cannot resolve market");
        console.log("   Set ORACLE_CAP_ID in .env to resolve the market\n");
        return;
      }
    } else {
      console.log("✅ Market is already resolved\n");
    }

    // Step 5: Try to redeem
    console.log("💰 Step 4: Attempting to redeem shares...");
    const redeemed = await tryRedeem(MARKET_ID);

    if (!redeemed) {
      console.log("\n⚠️  IMPORTANT LIMITATION:");
      console.log("   The current LMSR contract design does not allow market creators");
      console.log("   to withdraw their initial funding if they didn't purchase shares.");
      console.log("   Only funds from redeemed winning shares can be recovered.");
      console.log("\n   If you're the creator and didn't buy shares:");
      console.log("   - Your initial funding cannot be recovered with the current contract");
      console.log("   - This is a known limitation that would require a contract upgrade");
      console.log("   - Consider this when creating future markets\n");
    }

    // Final summary
    console.log("\n📊 Recovery Summary:");
    console.log(`   Market Balance: ${balanceSui} SUI`);
    console.log(`   Initial Funding: ${initialCostSui} SUI`);
    console.log(`   Market Resolved: ${market.is_resolved ? "Yes" : "No"}`);
    if (redeemed) {
      console.log(`   ✅ Funds recovered via redemption`);
    } else {
      console.log(`   ❌ No funds recovered (no winning shares or limitation)`);
    }
    console.log(`\n🔗 View market: https://suiscan.xyz/${NETWORK}/object/${MARKET_ID}\n`);

  } catch (error) {
    console.error("❌ Recovery failed:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run recovery
recoverFunds().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

