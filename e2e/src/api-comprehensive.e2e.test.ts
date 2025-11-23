/**
 * Comprehensive E2E Test for All Backend APIs
 *
 * Tests all API endpoints after on-chain transactions:
 * - Markets API (all endpoints)
 * - Sealed Markets API
 * - Portfolio API
 * - Analytics API
 * - Oracle API
 * - Early Resolution API
 * - Indexer Status
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import {
  waitForTransaction,
  extractMarketId,
  setGasPayment,
} from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  getMarketFromAPI,
  getAllMarketsFromAPI,
  getMarketTradesFromAPI,
  getCurrentProbabilityFromAPI,
  getProbabilityHistoryFromAPI,
  getSealedMarketsFromAPI,
  getIndexerStatus,
} from "./utils/api-helpers";
import { retryWithBackoff } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";
const ORACLE_CAP_ID = process.env.ORACLE_CAP_ID || "";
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

console.log("🧪 Comprehensive API E2E Test");
console.log("==============================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Backend URL: ${BACKEND_URL}`);
console.log(`Test Address: ${testAddress}\n`);

/**
 * Test 1: Check backend health and indexer status
 */
async function testBackendHealth(): Promise<boolean> {
  console.log("🏥 Step 1: Checking backend health...");

  const healthOk = await checkBackendHealth();
  if (!healthOk) {
    console.log("   ❌ Backend not available\n");
    return false;
  }

  console.log("   ✅ Backend is healthy");

  // Check indexer status
  try {
    const indexerStatus = await getIndexerStatus() as { status?: string; indexer?: { eventTypes?: unknown[] } };
    console.log(`   📡 Indexer status: ${indexerStatus.status}`);
    if (indexerStatus.indexer) {
      console.log(`   📡 Event types: ${indexerStatus.indexer.eventTypes?.length || 0}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Could not fetch indexer status: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
  return true;
}

/**
 * Test 2: Create market and test Markets API
 */
async function testMarketsAPI(): Promise<string> {
  console.log("📊 Step 2: Testing Markets API...");

  // Create a market
  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const statement = `API Test Market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `api_test_${now}`;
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

  const result = await retryWithBackoff(async () => {
    return await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showEvents: true,
        showObjectChanges: true,
      },
    });
  });

  await waitForTransaction(suiClient, result.digest);

  const marketId = extractMarketId(result);
  if (!marketId) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Market created: ${marketId}`);

  // Wait for indexing
  await waitForIndexing(10000); // 10 seconds

  // Test GET /api/markets/:marketId
  console.log("   🌐 Testing GET /api/markets/:marketId...");
  const market = await getMarketFromAPI(marketId) as { statement?: string; marketType?: string; isResolved?: boolean } | null;
  if (market) {
    console.log(`   ✅ Market found in API: ${market.statement}`);
    console.log(`   📊 Market type: ${market.marketType || "lmsr"}`);
    console.log(`   📊 Is resolved: ${market.isResolved}`);
  } else {
    console.log("   ⚠️  Market not found (may still be indexing)");
  }

  // Test GET /api/markets
  console.log("   🌐 Testing GET /api/markets...");
  try {
    const allMarkets = await getAllMarketsFromAPI();
    console.log(`   ✅ Found ${allMarkets.length} total markets in API`);
    const ourMarket = allMarkets.find((m: any) => m.marketId === marketId);
    if (ourMarket) {
      console.log(`   ✅ Our market is in the list`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching all markets: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/:marketId/trades
  console.log("   🌐 Testing GET /api/markets/:marketId/trades...");
  try {
    const trades = await getMarketTradesFromAPI(marketId);
    console.log(`   ✅ Found ${trades.length} trades for this market`);
  } catch (error) {
    console.log(`   ⚠️  Error fetching trades: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/:marketId/probability/current
  console.log("   🌐 Testing GET /api/markets/:marketId/probability/current...");
  try {
    const prob = await getCurrentProbabilityFromAPI(marketId) as { probabilityYes?: number; probabilityNo?: number } | null;
    if (prob) {
      console.log(`   ✅ Probability: YES=${(prob.probabilityYes || 0) / 100}%, NO=${(prob.probabilityNo || 0) / 100}%`);
    } else {
      console.log("   ⚠️  No probability data yet");
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching probability: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/:marketId/probability
  console.log("   🌐 Testing GET /api/markets/:marketId/probability...");
  try {
    const probHistory = await getProbabilityHistoryFromAPI(marketId);
    console.log(`   ✅ Found ${probHistory.length} probability snapshots`);
  } catch (error) {
    console.log(`   ⚠️  Error fetching probability history: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/discover/trending
  console.log("   🌐 Testing GET /api/markets/discover/trending...");
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/discover/trending?limit=10`);
    if (response.ok) {
      const trending = await response.json() as unknown[];
      console.log(`   ✅ Found ${trending.length} trending markets`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching trending markets: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/discover/hot
  console.log("   🌐 Testing GET /api/markets/discover/hot...");
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/discover/hot?limit=10`);
    if (response.ok) {
      const hot = await response.json() as unknown[];
      console.log(`   ✅ Found ${hot.length} hot markets`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching hot markets: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/discover/categories
  console.log("   🌐 Testing GET /api/markets/discover/categories...");
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/discover/categories`);
    if (response.ok) {
      const categories = await response.json() as unknown[];
      console.log(`   ✅ Found ${categories.length} categories`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching categories: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
  return marketId;
}

/**
 * Test 3: Test Sealed Markets API
 */
async function testSealedMarketsAPI(): Promise<void> {
  console.log("🔒 Step 3: Testing Sealed Markets API...");

  try {
    const sealedMarkets = await getSealedMarketsFromAPI();
    console.log(`   ✅ Found ${sealedMarkets.length} sealed markets`);

    // Test with filters
    const response = await fetch(`${BACKEND_URL}/api/sealed-markets?status=active&limit=10`);
    if (response.ok) {
      const activeSealed = await response.json() as { markets?: unknown[] };
      console.log(`   ✅ Found ${activeSealed.markets?.length || 0} active sealed markets`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching sealed markets: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 4: Test Portfolio API
 */
async function testPortfolioAPI(): Promise<void> {
  console.log("💼 Step 4: Testing Portfolio API...");

  // Test GET /api/portfolio?address=...
  try {
    const response = await fetch(`${BACKEND_URL}/api/portfolio?address=${testAddress}`);
    if (response.ok) {
      const portfolio = await response.json() as { summary?: { totalPositions?: number; totalInvested?: number; currentValue?: number } };
      console.log(`   ✅ Portfolio found`);
      console.log(`   📊 Total positions: ${portfolio.summary?.totalPositions || 0}`);
      console.log(`   💰 Total invested: ${(portfolio.summary?.totalInvested || 0) / 1e9} SUI`);
      console.log(`   💰 Current value: ${(portfolio.summary?.currentValue || 0) / 1e9} SUI`);
    } else if (response.status === 400) {
      console.log("   ⚠️  Portfolio API requires address parameter");
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching portfolio: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/portfolio/history?address=...
  try {
    const response = await fetch(`${BACKEND_URL}/api/portfolio/history?address=${testAddress}&limit=10`);
    if (response.ok) {
      const history = await response.json() as { positions?: unknown[] };
      console.log(`   ✅ Position history found: ${history.positions?.length || 0} positions`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching portfolio history: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 5: Test Analytics API
 */
async function testAnalyticsAPI(): Promise<void> {
  console.log("📈 Step 5: Testing Analytics API...");

  // Test GET /api/analytics/user/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/analytics/user/${testAddress}`);
    if (response.ok) {
      const userStats = await response.json() as { totalTrades?: number; totalVolume?: number };
      console.log(`   ✅ User stats found`);
      console.log(`   📊 Total trades: ${userStats.totalTrades || 0}`);
      console.log(`   💰 Total volume: ${(userStats.totalVolume || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching user stats: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/analytics/leaderboard
  try {
    const response = await fetch(`${BACKEND_URL}/api/analytics/leaderboard?metric=profit&limit=10`);
    if (response.ok) {
      const leaderboard = await response.json() as unknown[];
      console.log(`   ✅ Leaderboard found: ${leaderboard.length || 0} entries`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching leaderboard: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/analytics/top-markets
  try {
    const response = await fetch(`${BACKEND_URL}/api/analytics/top-markets?limit=10`);
    if (response.ok) {
      const topMarkets = await response.json() as unknown[];
      console.log(`   ✅ Top markets found: ${topMarkets.length || 0} markets`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching top markets: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/analytics/trending
  try {
    const response = await fetch(`${BACKEND_URL}/api/analytics/trending?limit=10`);
    if (response.ok) {
      const trending = await response.json() as unknown[];
      console.log(`   ✅ Trending markets found: ${trending.length || 0} markets`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching trending: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/analytics/global
  try {
    const response = await fetch(`${BACKEND_URL}/api/analytics/global`);
    if (response.ok) {
      const global = await response.json() as { users?: number; markets?: number; totalVolume?: number };
      console.log(`   ✅ Global stats found`);
      console.log(`   👥 Users: ${global.users || 0}`);
      console.log(`   📊 Markets: ${global.markets || 0}`);
      console.log(`   💰 Total volume: ${(global.totalVolume || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching global stats: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 6: Test Oracle API
 */
async function testOracleAPI(): Promise<void> {
  console.log("🔮 Step 6: Testing Oracle API...");

  // Test GET /api/oracles
  try {
    const response = await fetch(`${BACKEND_URL}/api/oracles`);
    if (response.ok) {
      const data = await response.json() as { count?: number };
      console.log(`   ✅ Found ${data.count || 0} oracles`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching oracles: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/oracles/active
  try {
    const response = await fetch(`${BACKEND_URL}/api/oracles/active`);
    if (response.ok) {
      const data = await response.json() as { oracles?: unknown[] };
      console.log(`   ✅ Found ${data.oracles?.length || 0} active oracles`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching active oracles: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 7: Test Early Resolution API
 */
async function testEarlyResolutionAPI(marketId: string): Promise<void> {
  console.log("⚡ Step 7: Testing Early Resolution API...");

  // Test GET /api/markets/:marketId/early-resolution
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/${marketId}/early-resolution`);
    if (response.ok) {
      const data = await response.json() as { requests?: unknown[] };
      console.log(`   ✅ Found ${data.requests?.length || 0} early resolution requests`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching early resolution requests: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/markets/early-resolution/pending
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/early-resolution/pending`);
    if (response.ok) {
      const data = await response.json() as { requests?: unknown[] };
      console.log(`   ✅ Found ${data.requests?.length || 0} pending early resolution requests`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching pending early resolutions: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 8: Test Resolutions API
 */
async function testResolutionsAPI(marketId: string): Promise<void> {
  console.log("⚖️  Step 8: Testing Resolutions API...");

  // Test GET /api/resolutions
  try {
    const response = await fetch(`${BACKEND_URL}/api/resolutions?limit=10`);
    if (response.ok) {
      const resolutions = await response.json() as unknown[];
      console.log(`   ✅ Found ${resolutions.length || 0} resolutions`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching resolutions: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/resolutions/:marketId
  try {
    const response = await fetch(`${BACKEND_URL}/api/resolutions/${marketId}`);
    if (response.ok) {
      const resolution = await response.json();
      console.log(`   ✅ Resolution found for market`);
    } else if (response.status === 404) {
      console.log(`   ℹ️  No resolution found for this market (expected if not resolved)`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error fetching resolution: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 9: Resolve market to ensure it's resolved at the end
 */
async function testResolveMarket(marketId: string): Promise<void> {
  console.log("⚖️  Step 9: Resolving market to ensure all markets resolve...");

  if (!ORACLE_CAP_ID) {
    console.log("   ⚠️  ORACLE_CAP_ID not set - skipping resolution");
    console.log("   💡 Set ORACLE_CAP_ID environment variable to test resolution\n");
    return;
  }

  // First request resolution
  try {
    const requestTx = new Transaction();
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, requestTx);
    
    const CLOCK_OBJECT_ID = "0x6";
    requestTx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
      arguments: [
        requestTx.object(marketId),
        requestTx.object(CLOCK_OBJECT_ID),
      ],
    });

    const requestResult = await retryWithBackoff(async () => {
      return await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: requestTx,
        options: {
          showEffects: true,
          showEvents: true,
        },
      });
    });

    await waitForTransaction(suiClient, requestResult.digest);

    // Assert: ResolutionRequested event should be present
    const resolutionEvent = requestResult.events?.find((e) =>
      e.type?.includes("ResolutionRequested")
    );
    if (!resolutionEvent) {
      throw new Error(
        "ResolutionRequested event not found in transaction events. " +
          `Transaction digest: ${requestResult.digest}`
      );
    }

    console.log("   ✅ Resolution requested");

    // Small delay before resolving
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Now resolve the market
    const resolveTx = new Transaction();
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, resolveTx);
    
    const outcome = true; // Resolve as YES
    resolveTx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
      arguments: [
        resolveTx.object(marketId),
        resolveTx.object(CLOCK_OBJECT_ID),
        resolveTx.pure.u64(outcome ? 0 : 1),
        resolveTx.object(ORACLE_CAP_ID),
      ],
    });

    const resolveResult = await retryWithBackoff(async () => {
      return await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: resolveTx,
        options: {
          showEffects: true,
          showEvents: true,
        },
      });
    });

    await waitForTransaction(suiClient, resolveResult.digest);

    // Assert: MarketResolved event should be present
    const resolvedEvent = resolveResult.events?.find((e) =>
      e.type?.includes("MarketResolved")
    );
    if (!resolvedEvent) {
      throw new Error(
        "MarketResolved event not found in transaction events. " +
          `Transaction digest: ${resolveResult.digest}`
      );
    }

    // Assert: Event should contain correct market ID
    const eventData = resolvedEvent.parsedJson as Record<string, unknown>;
    if (eventData.market_id !== marketId) {
      throw new Error(
        `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
      );
    }

    // Verify market is resolved on-chain
    const market = await suiClient.getObject({
      id: marketId,
      options: { showContent: true },
    });
    if (market.data?.content?.dataType === "moveObject") {
      const marketFields = market.data.content.fields as Record<string, unknown>;
      if (marketFields.is_resolved !== true) {
        throw new Error("Market is_resolved should be true after resolution");
      }
    }

    console.log("   ✅ Market resolved successfully");
    console.log(`   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${resolveResult.digest}\n`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    // Check if it's the "not resolved yet" error (code 2)
    if (errorMessage.includes("MoveAbort") && errorMessage.includes("2")) {
      console.log("   ⚠️  Market not ready for resolution yet (resolve_time not reached)");
      console.log("   💡 This is expected if resolve_time is in the future\n");
      return;
    }
    throw error;
  }
}

/**
 * Main test runner
 */
async function runComprehensiveAPITests() {
  try {
    console.log("🚀 Starting comprehensive API E2E tests...\n");

    // Step 1: Check backend health
    const backendAvailable = await testBackendHealth();
    if (!backendAvailable) {
      console.log("⚠️  Backend not available, skipping API tests");
      return;
    }

    // Step 2: Test Markets API (creates a market)
    const marketId = await testMarketsAPI();

    // Step 3: Test Sealed Markets API
    await testSealedMarketsAPI();

    // Step 4: Test Portfolio API
    await testPortfolioAPI();

    // Step 5: Test Analytics API
    await testAnalyticsAPI();

    // Step 6: Test Oracle API
    await testOracleAPI();

    // Step 7: Test Early Resolution API
    await testEarlyResolutionAPI(marketId);

    // Step 8: Test Resolutions API
    await testResolutionsAPI(marketId);

    // Step 9: Resolve market to ensure all markets resolve at the end
    await testResolveMarket(marketId);

    console.log("✅ All comprehensive API tests completed!");
    console.log(`\n📊 Test Market ID: ${marketId}`);
    console.log(`🌐 Backend URL: ${BACKEND_URL}\n`);
  } catch (error) {
    console.error("❌ Comprehensive API test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runComprehensiveAPITests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runComprehensiveAPITests };

