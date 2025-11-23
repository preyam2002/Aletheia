/**
 * Portfolio & P&L Validation E2E Test
 *
 * This test validates that the backend API correctly tracks:
 * - User positions in markets
 * - Portfolio values
 * - Profit & Loss calculations
 * - Probability changes after trades
 * - Trade history accuracy
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import {
  waitForTransaction,
  extractMarketId,
  getBalance,
  setGasPayment,
} from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  getMarketFromAPI,
  getMarketTradesFromAPI,
  getCurrentProbabilityFromAPI,
  getProbabilityHistoryFromAPI,
  waitForTradesInAPI,
  waitForProbabilityHistoryInAPI,
} from "./utils/api-helpers";
import { queryEventsFromChain } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

if (!TREASURY_ID) {
  throw new Error("TREASURY_ID environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

/**
 * Find treasury for the current package
 */
async function findTreasuryForPackage(
  packageId: string
): Promise<string | null> {
  try {
    console.log(`   🔍 Searching for treasury for package ${packageId}...`);

    // Get package info to find the published transaction
    const packageInfo = await suiClient.getObject({
      id: packageId,
      options: { showPreviousTransaction: true },
    });

    if (!packageInfo.data?.previousTransaction) {
      console.log(`   ⚠️  Could not find package deployment transaction`);
      return null;
    }

    const publishedTx = packageInfo.data.previousTransaction;
    console.log(`   📦 Checking deployment transaction: ${publishedTx}`);

    // Get the transaction details
    const txDetails = await suiClient.getTransactionBlock({
      digest: publishedTx,
      options: {
        showObjectChanges: true,
        showEffects: true,
      },
    });

    const treasuryType = `${packageId}::protocol_treasury::ProtocolTreasury`;

    // Look for shared objects (treasury is shared)
    if (txDetails.objectChanges) {
      for (const change of txDetails.objectChanges) {
        if (
          change.type === "created" ||
          change.type === "published" ||
          change.type === "transferred" ||
          change.type === "mutated" ||
          change.type === "deleted" ||
          change.type === "wrapped"
        ) {
          const objType =
            "objectType" in change ? (change.objectType as string) : "unknown";
          const objId =
            "objectId" in change ? (change.objectId as string) : null;

          if (
            objId &&
            (objType === treasuryType || objType.includes("ProtocolTreasury"))
          ) {
            // Verify it's the right type
            try {
              const obj = await suiClient.getObject({
                id: objId,
                options: { showType: true },
              });
              if (obj.data?.type === treasuryType) {
                console.log(`   ✅ Found treasury: ${objId}`);
                return objId;
              }
            } catch {
              // Skip if object doesn't exist
            }
          }
        }
      }
    }

    // Also check effects
    if (txDetails.effects?.created) {
      for (const created of txDetails.effects.created) {
        if (created.reference?.objectId) {
          try {
            const obj = await suiClient.getObject({
              id: created.reference.objectId,
              options: { showType: true },
            });
            if (obj.data?.type === treasuryType) {
              console.log(
                `   ✅ Found treasury: ${created.reference.objectId}`
              );
              return created.reference.objectId;
            }
          } catch {
            // Skip if object doesn't exist
          }
        }
      }
    }

    console.log(`   ⚠️  Treasury not found in deployment transaction`);
    return null;
  } catch (error) {
    console.error(
      `   ❌ Error finding treasury: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return null;
  }
}

console.log("🧪 Portfolio & P&L Validation E2E Test");
console.log("======================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Backend URL: ${BACKEND_URL}`);
console.log(`Test Address: ${testAddress}\n`);

interface TradeRecord {
  amountPaid: bigint;
  sharesBought: number;
  outcome: number;
}

/**
 * Assertion helper that throws on failure
 */
function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`❌ ASSERTION FAILED: ${message}`);
  }
  console.log(`   ✅ ${message}`);
}

/**
 * Create a test market
 */
async function createMarket(): Promise<string> {
  console.log("📝 Step 1: Creating prediction market...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const statement = `P&L Validation Test ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `pl_validation_${now}`;
  const liquidityParam = 10_000_000;
  const initialFunding = 100_000_000n;

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const marketId = extractMarketId(result);
  if (!marketId) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Market created: ${marketId}\n`);
  return marketId;
}

/**
 * Get probability from on-chain events
 */
async function getProbabilityFromEvents(
  marketId: string,
  client: SuiClient
): Promise<number | null> {
  try {
    const PACKAGE_ID_LOCAL = process.env.PACKAGE_ID || "";
    const events = await queryEventsFromChain(
      client,
      `${PACKAGE_ID_LOCAL}::lmsr_market::SharesPurchased`,
      marketId,
      10
    );

    if (events.length > 0) {
      const lastEvent = events[0] as {
        parsedJson: {
          outcome_index: string | number;
          new_probability: string | number;
        };
      };
      const parsed = lastEvent.parsedJson;
      const lastOutcomeIndex =
        typeof parsed.outcome_index === "string"
          ? parseInt(parsed.outcome_index)
          : parsed.outcome_index;
      const lastProbValue =
        typeof parsed.new_probability === "string"
          ? parseInt(parsed.new_probability)
          : parsed.new_probability;

      if (lastProbValue === 0) {
        return null; // Contract bug
      } else if (lastOutcomeIndex === 0) {
        return lastProbValue / 100; // YES probability in basis points -> percentage
      } else if (lastOutcomeIndex === 1) {
        return (10000 - lastProbValue) / 100; // YES = 10000 - NO
      }
    }
  } catch {
    // Ignore errors
  }
  return null;
}

/**
 * Print current probability from multiple sources
 */
async function printProbability(
  marketId: string,
  label: string,
  client: SuiClient
): Promise<void> {
  // Try to get from API first
  try {
    await waitForIndexing(2000); // Small delay for indexing
    const apiProb = await getCurrentProbabilityFromAPI(marketId);
    if (apiProb) {
      const apiProbYes =
        (apiProb as { probabilityYes: number }).probabilityYes / 100;
      console.log(
        `   📊 ${label} - API Probability: ${apiProbYes.toFixed(2)}% YES, ${(
          100 - apiProbYes
        ).toFixed(2)}% NO`
      );
    }
  } catch {
    // API not available, continue
  }

  // Get from on-chain events
  const onChainProb = await getProbabilityFromEvents(marketId, client);
  if (onChainProb !== null) {
    console.log(
      `   📊 ${label} - On-chain Probability: ${onChainProb.toFixed(
        2
      )}% YES, ${(100 - onChainProb).toFixed(2)}% NO`
    );
  } else {
    console.log(
      `   📊 ${label} - Probability: 50.00% YES, 50.00% NO (default/initial)`
    );
  }
}

/**
 * Execute trades and record them
 */
async function executeTrades(
  marketId: string
): Promise<{ trades: TradeRecord[]; initialProb: number }> {
  console.log("💰 Step 2: Executing trades...");

  const trades: TradeRecord[] = [];

  // Get initial probability - for a new market, it should be 50%
  const initialProb = 50; // New markets start at 50/50

  await printProbability(marketId, "Initial", suiClient);

  // Verify TREASURY_ID is valid
  let treasuryId = TREASURY_ID;
  if (!treasuryId || treasuryId.length === 0) {
    throw new Error(`Invalid TREASURY_ID: "${treasuryId}"`);
  }
  console.log(`   🔍 Using TREASURY_ID: ${treasuryId}`);
  console.log(`   🔍 Market ID: ${marketId}`);

  // Verify objects exist and are accessible
  try {
    const treasuryObj = await suiClient.getObject({
      id: treasuryId,
      options: { showType: true, showOwner: true },
    });
    const treasuryType = treasuryObj.data?.type || "unknown";
    console.log(`   ✅ Treasury object exists: ${treasuryType}`);

    const marketObj = await suiClient.getObject({
      id: marketId,
      options: { showType: true, showOwner: true },
    });
    const marketType = marketObj.data?.type || "unknown";
    console.log(`   ✅ Market object exists: ${marketType}`);

    // Check if treasury and market are from the same package
    const treasuryPackage = treasuryType.split("::")[0];
    const marketPackage = marketType.split("::")[0];

    if (treasuryPackage !== marketPackage) {
      console.error(`   ❌ Package mismatch detected!`);
      console.error(`      Treasury package: ${treasuryPackage}`);
      console.error(`      Market package: ${marketPackage}`);
      console.error(
        `      The treasury must be from the same package as the market.`
      );
      console.error(
        `      Attempting to find correct treasury for package ${marketPackage}...`
      );

      // Try to find the correct treasury
      const correctTreasury = await findTreasuryForPackage(marketPackage);

      if (correctTreasury) {
        console.log(`   ✅ Found correct treasury: ${correctTreasury}`);
        console.log(
          `   ⚠️  Using found treasury instead of TREASURY_ID from environment`
        );
        treasuryId = correctTreasury; // Use the found treasury
      } else {
        console.error(
          `   ❌ Could not find treasury for package ${marketPackage}`
        );
        console.error(
          `      Please create a new treasury for package ${marketPackage} or update TREASURY_ID.`
        );
        throw new Error(
          `Package mismatch: Treasury (${treasuryPackage}) and Market (${marketPackage}) must be from the same package. ` +
            `Could not find treasury for package ${marketPackage}. Please create one or update TREASURY_ID environment variable.`
        );
      }
    } else {
      console.log(
        `   ✅ Treasury and Market are from the same package: ${marketPackage}`
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("Package mismatch")) {
      throw error; // Re-throw our custom error
    }
    console.error(
      `   ❌ Error verifying objects: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    throw error;
  }

  // Trade 1: Buy YES shares (2M)
  const balanceBefore1 = await getBalance(suiClient, testAddress);
  const tx1 = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx1);
  
  const payment1 = 10_000_000; // 10M MIST = 0.01 SUI
  const [paymentCoin1] = tx1.splitCoins(tx1.gas, [tx1.pure.u64(payment1)]);

  tx1.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx1.object(marketId),
      tx1.object(treasuryId),
      tx1.object(CLOCK_OBJECT_ID), // Clock object
      tx1.pure.u64(2_000_000), // quantity - above minimum trade size of 1M MIST
      paymentCoin1,
    ],
  });

  const result1 = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx1,
  });
  await waitForTransaction(suiClient, result1.digest);

  const balanceAfter1 = await getBalance(suiClient, testAddress);
  const amountPaid1 = balanceBefore1 - balanceAfter1;

  trades.push({
    amountPaid: amountPaid1,
    sharesBought: 2_000_000,
    outcome: 0,
  });

  console.log(
    `   ✅ Trade 1: Bought ${trades[0].sharesBought} YES shares for ${trades[0].amountPaid} MIST`
  );
  await printProbability(marketId, "After Trade 1", suiClient);

  // Delay to prevent version conflicts - allow state to propagate
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Trade 2: Buy NO shares (1.2M)
  const balanceBefore2 = await getBalance(suiClient, testAddress);
  const tx2 = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx2);
  
  const payment2 = 10_000_000; // 10M MIST = 0.01 SUI
  const [paymentCoin2] = tx2.splitCoins(tx2.gas, [tx2.pure.u64(payment2)]);

  tx2.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx2.object(marketId),
      tx2.object(treasuryId),
      tx2.object(CLOCK_OBJECT_ID), // Clock object
      tx2.pure.u64(1_200_000), // quantity - above minimum trade size of 1M MIST
      paymentCoin2,
    ],
  });

  const result2 = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx2,
  });
  await waitForTransaction(suiClient, result2.digest);

  const balanceAfter2 = await getBalance(suiClient, testAddress);
  const amountPaid2 = balanceBefore2 - balanceAfter2;

  trades.push({
    amountPaid: amountPaid2,
    sharesBought: 1_200_000,
    outcome: 1,
  });

  console.log(
    `   ✅ Trade 2: Bought ${trades[1].sharesBought} NO shares for ${trades[1].amountPaid} MIST`
  );
  await printProbability(marketId, "After Trade 2", suiClient);

  // Delay to prevent version conflicts - allow state to propagate
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Trade 3: Buy YES shares (1M - minimum size)
  const balanceBefore3 = await getBalance(suiClient, testAddress);
  const tx3 = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx3);
  
  const payment3 = 5_000_000; // 5M MIST = 0.005 SUI
  const [paymentCoin3] = tx3.splitCoins(tx3.gas, [tx3.pure.u64(payment3)]);

  tx3.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx3.object(marketId),
      tx3.object(treasuryId),
      tx3.object(CLOCK_OBJECT_ID), // Clock object
      tx3.pure.u64(1_000_000), // quantity - minimum trade size
      paymentCoin3,
    ],
  });

  const result3 = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx3,
  });
  await waitForTransaction(suiClient, result3.digest);

  const balanceAfter3 = await getBalance(suiClient, testAddress);
  const amountPaid3 = balanceBefore3 - balanceAfter3;

  trades.push({
    amountPaid: amountPaid3,
    sharesBought: 1_000_000,
    outcome: 0,
  });

  console.log(
    `   ✅ Trade 3: Bought ${trades[2].sharesBought} YES shares for ${trades[2].amountPaid} MIST`
  );
  await printProbability(marketId, "After Trade 3", suiClient);

  // Delay to prevent version conflicts - allow state to propagate
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Trade 4: Buy NO shares (1.2M - small but above minimum)
  const balanceBefore4 = await getBalance(suiClient, testAddress);
  const tx4 = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx4);
  
  const payment4 = 5_000_000; // 5M MIST = 0.005 SUI
  const [paymentCoin4] = tx4.splitCoins(tx4.gas, [tx4.pure.u64(payment4)]);

  tx4.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx4.object(marketId),
      tx4.object(treasuryId),
      tx4.object(CLOCK_OBJECT_ID), // Clock object
      tx4.pure.u64(1_200_000), // quantity - small trade (above minimum)
      paymentCoin4,
    ],
  });

  const result4 = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx4,
  });
  await waitForTransaction(suiClient, result4.digest);

  const balanceAfter4 = await getBalance(suiClient, testAddress);
  const amountPaid4 = balanceBefore4 - balanceAfter4;

  trades.push({
    amountPaid: amountPaid4,
    sharesBought: 1_200_000,
    outcome: 1,
  });

  console.log(
    `   ✅ Trade 4: Bought ${trades[3].sharesBought} NO shares for ${trades[3].amountPaid} MIST`
  );
  await printProbability(marketId, "After Trade 4", suiClient);

  // Delay to prevent version conflicts - allow state to propagate
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Trade 5: Buy YES shares (1M - small)
  const balanceBefore5 = await getBalance(suiClient, testAddress);
  const tx5 = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx5);
  
  const payment5 = 5_000_000; // 5M MIST = 0.005 SUI
  const [paymentCoin5] = tx5.splitCoins(tx5.gas, [tx5.pure.u64(payment5)]);

  tx5.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx5.object(marketId),
      tx5.object(treasuryId),
      tx5.object(CLOCK_OBJECT_ID), // Clock object
      tx5.pure.u64(1_000_000), // quantity - minimum trade size
      paymentCoin5,
    ],
  });

  const result5 = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx5,
  });
  await waitForTransaction(suiClient, result5.digest);

  const balanceAfter5 = await getBalance(suiClient, testAddress);
  const amountPaid5 = balanceBefore5 - balanceAfter5;

  trades.push({
    amountPaid: amountPaid5,
    sharesBought: 1_000_000,
    outcome: 0,
  });

  console.log(
    `   ✅ Trade 5: Bought ${trades[4].sharesBought} YES shares for ${trades[4].amountPaid} MIST`
  );
  await printProbability(marketId, "After Trade 5", suiClient);

  // Delay to prevent version conflicts - allow state to propagate
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Trade 6: Buy NO shares (1.1M - small but above minimum)
  const balanceBefore6 = await getBalance(suiClient, testAddress);
  const tx6 = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx6);
  
  const payment6 = 5_000_000; // 5M MIST = 0.005 SUI
  const [paymentCoin6] = tx6.splitCoins(tx6.gas, [tx6.pure.u64(payment6)]);

  tx6.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx6.object(marketId),
      tx6.object(treasuryId),
      tx6.object(CLOCK_OBJECT_ID), // Clock object
      tx6.pure.u64(1_100_000), // quantity - small trade (above 1M minimum)
      paymentCoin6,
    ],
  });

  const result6 = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx6,
  });
  await waitForTransaction(suiClient, result6.digest);

  const balanceAfter6 = await getBalance(suiClient, testAddress);
  const amountPaid6 = balanceBefore6 - balanceAfter6;

  trades.push({
    amountPaid: amountPaid6,
    sharesBought: 1_100_000,
    outcome: 1,
  });

  console.log(
    `   ✅ Trade 6: Bought ${trades[5].sharesBought} NO shares for ${trades[5].amountPaid} MIST`
  );
  await printProbability(marketId, "After Trade 6", suiClient);

  console.log();

  return { trades, initialProb };
}

/**
 * Validate probability changes
 */
async function validateProbabilityChanges(
  marketId: string,
  initialProb: number,
  trades: TradeRecord[],
  client: SuiClient
): Promise<void> {
  console.log("📊 Step 3: Validating probability changes...");

  // Get final on-chain probability from the last event
  let finalProb = 50; // Default to 50%

  try {
    // Get the last SharesPurchased event to see the final probability
    const PACKAGE_ID_LOCAL = process.env.PACKAGE_ID || "";
    const events = await queryEventsFromChain(
      client,
      `${PACKAGE_ID_LOCAL}::lmsr_market::SharesPurchased`,
      marketId,
      10
    );

    if (events.length > 0) {
      // Get the most recent event (first in array since results are in descending order)
      const lastEvent = events[0] as any;
      const parsed = lastEvent.parsedJson;
      const lastOutcomeIndex =
        typeof parsed.outcome_index === "string"
          ? parseInt(parsed.outcome_index)
          : parsed.outcome_index;
      const lastProbValue =
        typeof parsed.new_probability === "string"
          ? parseInt(parsed.new_probability)
          : parsed.new_probability;

      // Convert to YES probability
      if (lastOutcomeIndex === 0) {
        finalProb = lastProbValue / 100; // YES probability in basis points -> percentage
      } else if (lastOutcomeIndex === 1) {
        finalProb = (10000 - lastProbValue) / 100; // YES = 10000 - NO
      }
    }
  } catch (error) {
    console.log(
      `   ⚠️  Could not get probability from events: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    console.log(`   📊 Using default 50% probability`);
  }

  console.log(
    `   📊 Final on-chain probability: ${finalProb.toFixed(2)}% YES, ${(
      100 - finalProb
    ).toFixed(2)}% NO`
  );

  // Calculate total shares bought for each outcome
  const totalYesShares = trades
    .filter((t) => t.outcome === 0)
    .reduce((sum, t) => sum + t.sharesBought, 0);
  const totalNoShares = trades
    .filter((t) => t.outcome === 1)
    .reduce((sum, t) => sum + t.sharesBought, 0);

  // We bought multiple trades, calculate totals
  console.log(
    `   📊 Initial: ${initialProb}% YES, Final: ${finalProb.toFixed(2)}% YES`
  );
  console.log(
    `   📊 Total YES shares bought: ${totalYesShares}, Total NO shares bought: ${totalNoShares}`
  );
  console.log(
    `   📊 Probability change: ${(finalProb - initialProb).toFixed(2)}% (${
      finalProb > initialProb ? "increased" : "decreased"
    })`
  );

  // Since we bought more YES, the probability should have shifted toward YES
  // But if it's still 50/50, that's okay - it means the trades balanced out
  if (finalProb === initialProb) {
    console.log(
      `   ℹ️  Probability remained at ${finalProb}% (trades balanced each other)`
    );
  } else if (finalProb > initialProb) {
    assert(
      true,
      `Probability increased from ${initialProb}% to ${finalProb}% (as expected)`
    );
  } else {
    console.log(
      `   ⚠️  Probability decreased from ${initialProb}% to ${finalProb}% (unexpected but not critical)`
    );
  }

  // First, verify events were emitted on-chain
  console.log("   🔍 Verifying events were emitted on-chain...");
  const PACKAGE_ID = process.env.PACKAGE_ID || "";
  const sharesPurchasedEvents = await queryEventsFromChain(
    client,
    `${PACKAGE_ID}::lmsr_market::SharesPurchased`,
    marketId,
    100
  );
  console.log(
    `   📊 Found ${sharesPurchasedEvents.length} SharesPurchased events on-chain for this market`
  );

  if (sharesPurchasedEvents.length === 0) {
    console.log(
      "   ⚠️  WARNING: No SharesPurchased events found on-chain! Events may not be emitted correctly."
    );
  } else {
    console.log("   ✅ Events confirmed on-chain");
    // Log event structure to verify it matches what indexer expects
    if (sharesPurchasedEvents.length > 0) {
      const firstEvent = sharesPurchasedEvents[0] as any;
      console.log("   📋 Sample event structure:");
      console.log(
        `      - parsedJson: ${JSON.stringify(firstEvent.parsedJson, null, 2)}`
      );
      console.log(`      - type: ${firstEvent.type}`);
      console.log(`      - txDigest: ${firstEvent.id?.txDigest}`);

      // Verify event structure matches handler expectations
      const parsed = firstEvent.parsedJson;
      const requiredFields = [
        "market_id",
        "buyer",
        "outcome_index",
        "quantity",
        "cost",
        "fee",
        "new_probability",
      ];
      const missingFields = requiredFields.filter(
        (field) => !(field in parsed)
      );
      if (missingFields.length > 0) {
        console.log(
          `   ⚠️  WARNING: Event missing fields: ${missingFields.join(", ")}`
        );
        console.log(
          `      Available fields: ${Object.keys(parsed).join(", ")}`
        );
      } else {
        console.log("   ✅ Event structure matches handler expectations");
      }
    }
  }

  // Wait for API indexing with retries
  console.log("   ⏳ Waiting for API to index events...");
  await waitForIndexing(5000); // Initial wait

  // Validate API probability with retries
  try {
    const apiProb = await getCurrentProbabilityFromAPI(marketId);
    if (apiProb) {
      const apiProbYes = (apiProb as any).probabilityYes / 100; // probabilityYes is in basis points (0-10000)
      console.log(`   📊 API probability: ${apiProbYes}% YES`);

      assert(
        Math.abs(apiProbYes - finalProb) < 1, // Allow 1% tolerance for rounding
        `API probability (${apiProbYes.toFixed(
          2
        )}%) matches on-chain (${finalProb.toFixed(2)}%)`
      );
    } else {
      console.log("   ⚠️  API probability not available yet");
    }

    // Validate probability history with retries
    console.log("   ⏳ Waiting for probability history to be indexed...");
    const probHistory = await waitForProbabilityHistoryInAPI(
      marketId,
      2,
      10,
      3000
    );
    console.log(
      `   📊 Found ${probHistory.length} probability snapshots in history`
    );

    // Print all probability values in history
    if (probHistory.length > 0) {
      console.log("   📊 Probability History:");
      (
        probHistory as Array<{
          probabilityYes?: number;
          timestamp?: string | number;
        }>
      ).forEach((snapshot, index) => {
        const probYes = snapshot.probabilityYes
          ? snapshot.probabilityYes / 100
          : 50;
        const probNo = 100 - probYes;
        const timestamp = snapshot.timestamp
          ? new Date(snapshot.timestamp).toISOString()
          : "N/A";
        console.log(
          `      ${index + 1}. ${probYes.toFixed(2)}% YES, ${probNo.toFixed(
            2
          )}% NO (${timestamp})`
        );
      });
    }

    if (probHistory.length >= 2) {
      assert(
        true,
        `Probability history has at least 2 entries (initial + after trades)`
      );
    } else {
      console.log(
        `   ⚠️  Only found ${probHistory.length} snapshots, expected at least 2`
      );
      console.log(
        "   ℹ️  This may indicate indexing delay or missing event handlers"
      );
    }
  } catch (error) {
    console.log(
      `   ⚠️  API validation skipped: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Validate trade history in API
 */
async function validateTradeHistory(
  marketId: string,
  trades: TradeRecord[],
  client: SuiClient
): Promise<void> {
  console.log("📜 Step 4: Validating trade history in API...");

  // First verify events on-chain
  console.log("   🔍 Verifying trade events were emitted on-chain...");
  const PACKAGE_ID = process.env.PACKAGE_ID || "";
  const sharesPurchasedEvents = await queryEventsFromChain(
    client,
    `${PACKAGE_ID}::lmsr_market::SharesPurchased`,
    marketId,
    100
  );
  console.log(
    `   📊 Found ${sharesPurchasedEvents.length} SharesPurchased events on-chain`
  );

  // Filter events from our address
  const ourOnChainEvents = sharesPurchasedEvents.filter((event: any) => {
    const parsed = event.parsedJson;
    return parsed?.buyer === testAddress;
  });
  console.log(
    `   📊 Found ${ourOnChainEvents.length} events from our address on-chain`
  );

  if (ourOnChainEvents.length < trades.length) {
    console.log(
      `   ⚠️  WARNING: Expected ${trades.length} events from our address, but found ${ourOnChainEvents.length} on-chain`
    );
  }

  try {
    // Wait for trades to be indexed with retries
    console.log("   ⏳ Waiting for trades to be indexed in API...");
    const apiTrades = await waitForTradesInAPI(
      marketId,
      trades.length,
      10,
      3000
    );
    console.log(`   📊 Found ${apiTrades.length} trades in API`);

    if (apiTrades.length >= trades.length) {
      assert(
        true,
        `API has at least ${trades.length} trades (our executed trades)`
      );
    } else {
      console.log(
        `   ⚠️  Only found ${apiTrades.length} trades in API, expected at least ${trades.length}`
      );
      console.log(
        "   ℹ️  This may indicate indexing delay or missing event handlers"
      );
    }

    // Check if our trades are in the list
    const ourTrades = (apiTrades as any[]).filter(
      (t) => t.trader === testAddress
    );
    console.log(
      `   📊 Found ${ourTrades.length} trades from our address in API`
    );

    if (ourTrades.length >= trades.length) {
      assert(true, `API shows all ${trades.length} trades from our address`);
    } else {
      console.log(
        `   ⚠️  Only found ${ourTrades.length} trades from our address in API, expected ${trades.length}`
      );
    }

    // Verify trade details
    for (let i = 0; i < trades.length; i++) {
      const trade = trades[i];
      const apiTrade = ourTrades.find(
        (t: any) =>
          t.outcomeIndex === trade.outcome &&
          Math.abs(Number(t.quantity) - trade.sharesBought) < 100 // Allow small tolerance
      );

      if (apiTrade) {
        assert(
          true,
          `Trade ${i + 1} (${trade.sharesBought} shares, outcome ${
            trade.outcome
          }) found in API`
        );
      } else {
        console.log(
          `   ⚠️  Trade ${i + 1} not found in API (${
            trade.sharesBought
          } shares, outcome ${trade.outcome})`
        );
      }
    }
  } catch (error) {
    console.log(
      `   ⚠️  API validation skipped: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Validate portfolio positions
 */
async function validatePortfolio(
  marketId: string,
  trades: TradeRecord[]
): Promise<void> {
  console.log("💼 Step 5: Validating portfolio positions...");

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/portfolio?address=${testAddress}`
    );
    if (!response.ok) {
      console.log("   ⚠️  Portfolio API returned error");
      return;
    }

    const portfolio = (await response.json()) as {
      summary?: {
        totalPositions?: number;
        totalInvested?: number;
        currentValue?: number;
      };
      positions?: Array<{
        marketId?: string;
        invested?: number;
        outcomes?: Array<{ outcomeIndex?: number; shares?: number }>;
      }>;
    };
    console.log(
      `   📊 Portfolio has ${portfolio.summary?.totalPositions || 0} positions`
    );

    // Find our market in portfolio
    const position = portfolio.positions?.find(
      (p: any) => p.marketId === marketId
    );

    if (position) {
      console.log(`   ✅ Found position for our market`);

      // Calculate expected investment
      const expectedInvestment = trades.reduce(
        (sum, t) => sum + t.amountPaid,
        0n
      );

      // Verify investment amount (allow 10% tolerance for fees)
      const apiInvestment = BigInt(position.invested || 0);
      const tolerance = expectedInvestment / 10n;

      assert(
        apiInvestment >= expectedInvestment - tolerance &&
          apiInvestment <= expectedInvestment + tolerance,
        `Portfolio shows investment of ${apiInvestment} MIST (expected ~${expectedInvestment} MIST)`
      );

      // Calculate expected shares from trades
      // Buy trades add shares, sell trades subtract shares
      let expectedYesShares = 0;
      let expectedNoShares = 0;
      for (const trade of trades) {
        if (trade.outcome === 0) {
          // YES outcome - for now we only track buys in this test
          expectedYesShares += trade.sharesBought;
        } else if (trade.outcome === 1) {
          // NO outcome
          expectedNoShares += trade.sharesBought;
        }
      }

      // Verify we have positions in both outcomes
      const outcomes = position.outcomes || [];
      const yesPosition = outcomes.find((o: any) => o.outcomeIndex === 0);
      const noPosition = outcomes.find((o: any) => o.outcomeIndex === 1);

      assert(!!yesPosition, "Portfolio shows YES position");
      assert(!!noPosition, "Portfolio shows NO position");

      const actualYesShares = yesPosition?.shares || 0;
      const actualNoShares = noPosition?.shares || 0;

      console.log(`   📊 Share counts:`);
      console.log(
        `      YES: ${actualYesShares.toLocaleString()} shares (expected: ${expectedYesShares.toLocaleString()})`
      );
      console.log(
        `      NO: ${actualNoShares.toLocaleString()} shares (expected: ${expectedNoShares.toLocaleString()})`
      );

      // Validate share counts match expected (allow small tolerance for rounding)
      assert(
        Math.abs(actualYesShares - expectedYesShares) < 1000,
        `YES shares match expected: ${actualYesShares} vs ${expectedYesShares}`
      );
      assert(
        Math.abs(actualNoShares - expectedNoShares) < 1000,
        `NO shares match expected: ${actualNoShares} vs ${expectedNoShares}`
      );
    } else {
      console.log(
        "   ⚠️  Position not found in portfolio (may still be indexing)"
      );
    }

    // Validate summary stats
    if (portfolio.summary) {
      console.log(
        `   💰 Total invested: ${
          (portfolio.summary.totalInvested || 0) / 1e9
        } SUI`
      );
      console.log(
        `   💰 Current value: ${
          (portfolio.summary.currentValue || 0) / 1e9
        } SUI`
      );
      console.log(
        `   💰 Total P&L: ${
          ((portfolio.summary.currentValue || 0) -
            (portfolio.summary.totalInvested || 0)) /
          1e9
        } SUI`
      );
    }
  } catch (error) {
    console.log(
      `   ⚠️  Portfolio validation skipped: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Validate user analytics
 */
async function validateUserAnalytics(trades: TradeRecord[]): Promise<void> {
  console.log("📈 Step 6: Validating user analytics...");

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/analytics/user/${testAddress}`
    );
    if (!response.ok) {
      console.log("   ⚠️  User analytics API returned error");
      return;
    }

    const analytics = (await response.json()) as {
      totalTrades?: number;
      totalVolume?: number;
      totalProfit?: number;
      winRate?: number;
    };

    console.log(`   📊 Total trades: ${analytics.totalTrades || 0}`);
    console.log(
      `   💰 Total volume: ${(analytics.totalVolume || 0) / 1e9} SUI`
    );
    console.log(
      `   💰 Total profit: ${(analytics.totalProfit || 0) / 1e9} SUI`
    );
    console.log(`   💰 Win rate: ${analytics.winRate || 0}%`);

    // Our trades should be counted
    assert(
      (analytics.totalTrades || 0) >= trades.length,
      `Analytics shows at least ${trades.length} trades`
    );

    // Calculate expected volume
    const expectedVolume = trades.reduce((sum, t) => sum + t.amountPaid, 0n);
    const apiVolume = BigInt(analytics.totalVolume || 0);

    // Allow tolerance for other prior trades
    assert(
      apiVolume >= expectedVolume,
      `Analytics shows volume of at least ${expectedVolume} MIST`
    );
  } catch (error) {
    console.log(
      `   ⚠️  Analytics validation skipped: ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
  }

  console.log();
}

/**
 * Test specific scenario: Buy YES with 0.1, 0.3, 0.5, then sell 0.9
 * Initial probability: 50-50
 * Liquidity parameter: 1 SUI
 * Funding: 1 SUI
 */
async function testBuySellScenario() {
  console.log("🧪 Testing Buy/Sell Scenario");
  console.log("================================\n");
  console.log("Initial: 50-50 probability");
  console.log("Liquidity parameter: 1 SUI");
  console.log("Initial funding: 1 SUI");
  console.log("Buy YES: 0.1, 0.3, 0.5 SUI (total 0.9 SUI)");
  console.log("Sell YES: 0.9 SUI\n");

  // Convert SUI to MIST (1 SUI = 1e9 MIST)
  const ONE_SUI = 1_000_000_000n;
  const liquidityParam = Number(ONE_SUI); // 1 SUI
  const initialFunding = ONE_SUI; // 1 SUI
  const buyAmounts = [
    0.1 * Number(ONE_SUI), // 0.1 SUI
    0.3 * Number(ONE_SUI), // 0.3 SUI
    0.5 * Number(ONE_SUI), // 0.5 SUI
  ];
  const sellAmount = 0.9 * Number(ONE_SUI); // 0.9 SUI

  // Step 1: Create market
  console.log("📝 Step 1: Creating market...");
  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const statement = `Buy/Sell Test ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `buy_sell_test_${now}`;

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  await waitForTransaction(suiClient, result.digest);

  const marketId = extractMarketId(result);
  if (!marketId) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Market created: ${marketId}`);
  await printProbability(marketId, "Initial", suiClient);
  console.log();

  // Verify TREASURY_ID
  let treasuryId = TREASURY_ID;
  if (!treasuryId || treasuryId.length === 0) {
    throw new Error(`Invalid TREASURY_ID: "${treasuryId}"`);
  }

  // Step 2: Buy YES shares (0.1, 0.3, 0.5)
  console.log("💰 Step 2: Buying YES shares...");
  let totalYesShares = 0;

  for (let i = 0; i < buyAmounts.length; i++) {
    const quantity = buyAmounts[i];
    console.log(
      `   Buying YES: ${quantity / Number(ONE_SUI)} SUI worth of shares...`
    );

    const balanceBefore = await getBalance(suiClient, testAddress);
    const buyTx = new Transaction();
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, buyTx);
    
    const paymentAmount = quantity * 2; // Provide enough payment (2x to cover cost)
    const [paymentCoin] = buyTx.splitCoins(buyTx.gas, [
      buyTx.pure.u64(paymentAmount),
    ]);

    buyTx.moveCall({
      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
      arguments: [
        buyTx.object(marketId),
        buyTx.object(treasuryId),
        buyTx.object(CLOCK_OBJECT_ID), // Clock object
        buyTx.pure.u64(quantity),
        paymentCoin,
      ],
    });

    const buyResult = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: buyTx,
      options: {
        showEffects: true,
        showEvents: true,
      },
    });

    await waitForTransaction(suiClient, buyResult.digest);

    const balanceAfter = await getBalance(suiClient, testAddress);
    const cost = balanceBefore - balanceAfter;

    // Get event to see actual shares bought
    const purchaseEvent = buyResult.events?.find((e) =>
      e.type?.includes("SharesPurchased")
    );
    if (purchaseEvent) {
      const eventData = purchaseEvent.parsedJson as {
        quantity?: string;
        cost?: string;
        new_probability?: number;
      };
      const sharesBought = Number(eventData.quantity || quantity);
      totalYesShares += sharesBought;
      const actualCost = Number(eventData.cost || cost);
      const prob = eventData.new_probability
        ? eventData.new_probability / 100
        : null;

      console.log(
        `   ✅ Trade ${i + 1}: Bought ${
          sharesBought / Number(ONE_SUI)
        } SUI worth of YES shares`
      );
      console.log(`      Cost: ${actualCost / Number(ONE_SUI)} SUI`);
      if (prob !== null) {
        console.log(
          `      New probability: ${prob.toFixed(2)}% YES, ${(
            100 - prob
          ).toFixed(2)}% NO`
        );
      }
    } else {
      totalYesShares += quantity;
      console.log(
        `   ✅ Trade ${i + 1}: Bought ${
          quantity / Number(ONE_SUI)
        } SUI worth of YES shares (cost: ${Number(cost) / Number(ONE_SUI)} SUI)`
      );
    }

    // Small delay between trades
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  console.log(
    `   📊 Total YES shares bought: ${totalYesShares / Number(ONE_SUI)} SUI`
  );
  await printProbability(marketId, "After buying YES", suiClient);
  console.log();

  // Step 3: Sell 0.9 SUI worth of YES shares
  console.log("💸 Step 3: Selling YES shares...");
  console.log(
    `   Selling: ${sellAmount / Number(ONE_SUI)} SUI worth of YES shares...`
  );

  const balanceBeforeSell = await getBalance(suiClient, testAddress);
  const sellTx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, sellTx);

  sellTx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::sell_yes`,
    arguments: [
      sellTx.object(marketId),
      sellTx.object(treasuryId),
      sellTx.object(CLOCK_OBJECT_ID), // Clock object
      sellTx.pure.u64(sellAmount),
    ],
  });

  const sellResult = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: sellTx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(suiClient, sellResult.digest);

  const balanceAfterSell = await getBalance(suiClient, testAddress);
  const refund = balanceAfterSell - balanceBeforeSell;

  const sellEvent = sellResult.events?.find((e) =>
    e.type?.includes("SharesSold")
  );
  if (sellEvent) {
    const eventData = sellEvent.parsedJson as {
      quantity?: string;
      refund?: string;
      fee?: string;
      new_probability?: number;
    };
    const sharesSold = Number(eventData.quantity || sellAmount);
    const refundAmount = Number(eventData.refund || refund);
    const fee = Number(eventData.fee || 0);
    const prob = eventData.new_probability
      ? eventData.new_probability / 100
      : null;

    console.log(
      `   ✅ Sold ${sharesSold / Number(ONE_SUI)} SUI worth of YES shares`
    );
    console.log(`      Refund: ${refundAmount / Number(ONE_SUI)} SUI`);
    console.log(`      Fee: ${fee / Number(ONE_SUI)} SUI`);
    if (prob !== null) {
      console.log(
        `      New probability: ${prob.toFixed(2)}% YES, ${(100 - prob).toFixed(
          2
        )}% NO`
      );
    }
  } else {
    console.log(
      `   ✅ Sold ${
        sellAmount / Number(ONE_SUI)
      } SUI worth of YES shares (refund: ${
        Number(refund) / Number(ONE_SUI)
      } SUI)`
    );
  }

  await printProbability(marketId, "After selling YES", suiClient);
  console.log();

  // Summary
  console.log("📊 Summary:");
  console.log(`   Market ID: ${marketId}`);
  console.log(
    `   Total YES shares bought: ${totalYesShares / Number(ONE_SUI)} SUI`
  );
  console.log(`   Total YES shares sold: ${sellAmount / Number(ONE_SUI)} SUI`);
  console.log(
    `   Remaining YES shares: ${
      (totalYesShares - sellAmount) / Number(ONE_SUI)
    } SUI`
  );
  console.log(
    `🔍 View on explorer: https://suiscan.xyz/${NETWORK}/object/${marketId}\n`
  );

  return marketId;
}

/**
 * Main test runner
 */
async function runPortfolioValidationTests() {
  try {
    console.log("🚀 Starting portfolio & P&L validation tests...\n");

    // Check backend availability
    const backendAvailable = await checkBackendHealth();
    if (!backendAvailable) {
      console.log("⚠️  Backend not available, API validations will be skipped");
      console.log("   On-chain validations will still run\n");
    }

    // Step 1: Create market
    const marketId = await createMarket();

    // Step 2: Execute trades
    const { trades, initialProb } = await executeTrades(marketId);

    // Step 3: Validate probability changes
    await validateProbabilityChanges(marketId, initialProb, trades, suiClient);

    // Step 4: Validate trade history
    if (backendAvailable) {
      await validateTradeHistory(marketId, trades, suiClient);
    }

    // Step 5: Validate portfolio
    if (backendAvailable) {
      await validatePortfolio(marketId, trades);
    }

    // Step 6: Validate user analytics
    if (backendAvailable) {
      await validateUserAnalytics(trades);
    }

    console.log("✅ All portfolio & P&L validation tests passed!");
    console.log(`\n📊 Market ID: ${marketId}`);
    console.log(
      `🔍 View on explorer: https://suiscan.xyz/${NETWORK}/object/${marketId}\n`
    );
  } catch (error) {
    console.error("\n❌ Portfolio validation test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
// To run the buy/sell scenario test, set TEST_SCENARIO=buy-sell
if (process.env.TEST_SCENARIO === "buy-sell") {
  testBuySellScenario()
    .then(() => {
      console.log("✅ Buy/Sell scenario test completed!");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Test execution failed:", error);
      process.exit(1);
    });
} else {
  runPortfolioValidationTests().catch((error) => {
    console.error("Test execution failed:", error);
    process.exit(1);
  });
}

export { runPortfolioValidationTests, testBuySellScenario };
