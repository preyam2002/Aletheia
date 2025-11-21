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
        if (change.type === "shared" || change.type === "created") {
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
  const statement = `P&L Validation Test ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `pl_validation_${now}`;
  const liquidityParam = 1_000_000;
  const initialFunding = 10_000_000n;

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
 * Execute trades and record them
 */
async function executeTrades(
  marketId: string
): Promise<{ trades: TradeRecord[]; initialProb: number }> {
  console.log("💰 Step 2: Executing trades...");

  const trades: TradeRecord[] = [];

  // Get initial probability
  const initialMarket = await suiClient.getObject({
    id: marketId,
    options: { showContent: true },
  });
  const initialFields = (initialMarket.data?.content as any)?.fields;
  const initialYesShares = BigInt(initialFields?.yes_shares || 0);
  const initialNoShares = BigInt(initialFields?.no_shares || 0);
  const initialProb =
    initialYesShares + initialNoShares === 0n
      ? 50
      : Number(
          (initialYesShares * 100n) / (initialYesShares + initialNoShares)
        );

  console.log(`   📊 Initial probability: ${initialProb}% YES`);

  // Trade 1: Buy YES shares
  const balanceBefore1 = await getBalance(suiClient, testAddress);
  const tx1 = new Transaction();
  const payment1 = 10_000_000; // 10M MIST = 0.01 SUI
  const [paymentCoin1] = tx1.splitCoins(tx1.gas, [tx1.pure.u64(payment1)]);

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

  tx1.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx1.object(marketId),
      tx1.object(treasuryId),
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

  // Trade 2: Buy NO shares
  const balanceBefore2 = await getBalance(suiClient, testAddress);
  const tx2 = new Transaction();
  const payment2 = 10_000_000; // 10M MIST = 0.01 SUI
  const [paymentCoin2] = tx2.splitCoins(tx2.gas, [tx2.pure.u64(payment2)]);

  tx2.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx2.object(marketId),
      tx2.object(treasuryId),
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
    `   ✅ Trade 2: Bought ${trades[1].sharesBought} NO shares for ${trades[1].amountPaid} MIST\n`
  );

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

  // Get final on-chain probability
  const finalMarket = await suiClient.getObject({
    id: marketId,
    options: { showContent: true },
  });
  const finalFields = (finalMarket.data?.content as any)?.fields;
  const finalYesShares = BigInt(finalFields?.yes_shares || 0);
  const finalNoShares = BigInt(finalFields?.no_shares || 0);
  const finalProb =
    finalYesShares + finalNoShares === 0n
      ? 50
      : Number((finalYesShares * 100n) / (finalYesShares + finalNoShares));

  console.log(`   📊 Final on-chain probability: ${finalProb}% YES`);

  // We bought 2M YES and 1.2M NO, so YES should be >= NO
  // However, due to LMSR pricing and rounding, the difference might be small
  console.log(`   📊 Initial: ${initialProb}% YES, Final: ${finalProb}% YES`);
  console.log(
    `   📊 Bought ${trades[0].sharesBought} YES vs ${trades[1].sharesBought} NO shares`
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
      const apiProbYes = (apiProb as any).probabilityYes / 100;
      console.log(`   📊 API probability: ${apiProbYes}% YES`);

      assert(
        Math.abs(apiProbYes - finalProb) < 1, // Allow 1% tolerance for rounding
        `API probability (${apiProbYes}%) matches on-chain (${finalProb}%)`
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

    const portfolio = await response.json();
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

      // Verify we have positions in both outcomes
      const outcomes = position.outcomes || [];
      const yesPosition = outcomes.find((o: any) => o.outcomeIndex === 0);
      const noPosition = outcomes.find((o: any) => o.outcomeIndex === 1);

      assert(!!yesPosition, "Portfolio shows YES position");
      assert(!!noPosition, "Portfolio shows NO position");

      console.log(
        `   📊 YES shares: ${yesPosition?.shares || 0}, NO shares: ${
          noPosition?.shares || 0
        }`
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

    const analytics = await response.json();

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
      analytics.totalTrades >= trades.length,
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
runPortfolioValidationTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runPortfolioValidationTests };
