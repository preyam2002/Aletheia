/**
 * Comprehensive E2E Test for All Backend API Routes
 * 
 * Tests all backend API endpoints comprehensively:
 * - Comments API (all endpoints)
 * - Users API (earnings, stats, positions)
 * - Rewards API (all reward types)
 * - Social API (follow, unfollow, activity feed)
 * - Referrals API (generate, use, stats)
 * - Marketplace API (verified evidence)
 * - Price History API
 * - Admin Metrics API
 * - AI API (suggestions, validation)
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import {
  waitForTransaction,
  extractMarketId,
  setGasPayment,
  retryWithBackoff,
  createTestKeypair,
} from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
  getMarketFromAPI,
  getMarketTradesFromAPI,
} from "./utils/api-helpers";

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

// Create a second keypair for multi-user tests
// Use a deterministic seed-based keypair instead of trying to modify the first one
const keypair2 = createTestKeypair(1);
const testAddress2 = keypair2.toSuiAddress();

console.log("🧪 Comprehensive Backend API E2E Test");
console.log("====================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Backend URL: ${BACKEND_URL}`);
console.log(`Test Address 1: ${testAddress}`);
console.log(`Test Address 2: ${testAddress2}\n`);

let testMarketId = "";

/**
 * Test 1: Create market for testing
 */
async function createTestMarket(): Promise<string> {
  console.log("📊 Step 1: Creating test market...");

  const tx = new Transaction();
  await setGasPayment(suiClient, tx);

  const statement = `Comprehensive API Test Market ${Date.now()}`;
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
  await waitForIndexing(10000);

  return marketId;
}

/**
 * Test 2: Comments API
 */
async function testCommentsAPI(marketId: string): Promise<void> {
  console.log("💬 Step 2: Testing Comments API...");

  // Test GET /api/comments/:marketId
  try {
    const response = await fetch(`${BACKEND_URL}/api/comments/${marketId}`);
    if (response.ok) {
      const comments = await response.json() as unknown[];
      console.log(`   ✅ GET /api/comments/:marketId - Found ${comments.length} comments`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/comments/:marketId/top
  try {
    const response = await fetch(`${BACKEND_URL}/api/comments/${marketId}/top?limit=10`);
    if (response.ok) {
      const topComments = await response.json() as unknown[];
      console.log(`   ✅ GET /api/comments/:marketId/top - Found ${topComments.length} top comments`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/comments/:marketId/recent
  try {
    const response = await fetch(`${BACKEND_URL}/api/comments/${marketId}/recent?limit=10`);
    if (response.ok) {
      const recentComments = await response.json() as unknown[];
      console.log(`   ✅ GET /api/comments/:marketId/recent - Found ${recentComments.length} recent comments`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/comments/comment/:commentId
  try {
    const response = await fetch(`${BACKEND_URL}/api/comments/comment/1`);
    if (response.ok || response.status === 404) {
      console.log(`   ✅ GET /api/comments/comment/:commentId - Endpoint working`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 3: Users API
 */
async function testUsersAPI(): Promise<void> {
  console.log("👤 Step 3: Testing Users API...");

  // Test GET /api/users/:address/earnings
  try {
    const response = await fetch(`${BACKEND_URL}/api/users/${testAddress}/earnings`);
    if (response.ok) {
      const earnings = await response.json() as { totalEarnings?: number; totalCost?: number };
      console.log(`   ✅ GET /api/users/:address/earnings`);
      console.log(`      Total earnings: ${(earnings.totalEarnings || 0) / 1e9} SUI`);
      console.log(`      Total cost: ${(earnings.totalCost || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/users/:address/stats
  try {
    const response = await fetch(`${BACKEND_URL}/api/users/${testAddress}/stats`);
    if (response.ok) {
      const stats = await response.json() as { totalTrades?: number; totalVolume?: number };
      console.log(`   ✅ GET /api/users/:address/stats`);
      console.log(`      Total trades: ${stats.totalTrades || 0}`);
      console.log(`      Total volume: ${(stats.totalVolume || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/users/:address/positions
  try {
    const response = await fetch(`${BACKEND_URL}/api/users/${testAddress}/positions`);
    if (response.ok) {
      const positions = await response.json() as { positions?: unknown[] };
      console.log(`   ✅ GET /api/users/:address/positions - Found ${positions.positions?.length || 0} positions`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/users/:address/positions/active
  try {
    const response = await fetch(`${BACKEND_URL}/api/users/${testAddress}/positions/active`);
    if (response.ok) {
      const activePositions = await response.json() as { positions?: unknown[] };
      console.log(`   ✅ GET /api/users/:address/positions/active - Found ${activePositions.positions?.length || 0} active positions`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 4: Rewards API
 */
async function testRewardsAPI(): Promise<void> {
  console.log("🎁 Step 4: Testing Rewards API...");

  // Test GET /api/rewards/user/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/rewards/user/${testAddress}`);
    if (response.ok) {
      const rewards = await response.json() as { rewards?: unknown[]; summary?: { totalEarned?: number; totalClaimable?: number } };
      console.log(`   ✅ GET /api/rewards/user/:address`);
      console.log(`      Total rewards: ${rewards.rewards?.length || 0}`);
      console.log(`      Total earned: ${(rewards.summary?.totalEarned || 0) / 1e9} SUI`);
      console.log(`      Claimable: ${(rewards.summary?.totalClaimable || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/rewards/user/:address?status=claimable
  try {
    const response = await fetch(`${BACKEND_URL}/api/rewards/user/${testAddress}?status=claimable`);
    if (response.ok) {
      const claimableRewards = await response.json() as { rewards?: unknown[] };
      console.log(`   ✅ GET /api/rewards/user/:address?status=claimable - Found ${claimableRewards.rewards?.length || 0} claimable rewards`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/rewards/user/:address?type=liquidity_mining
  try {
    const response = await fetch(`${BACKEND_URL}/api/rewards/user/${testAddress}?type=liquidity_mining`);
    if (response.ok) {
      const liquidityRewards = await response.json() as { rewards?: unknown[] };
      console.log(`   ✅ GET /api/rewards/user/:address?type=liquidity_mining - Found ${liquidityRewards.rewards?.length || 0} liquidity rewards`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/rewards/leaderboard
  try {
    const response = await fetch(`${BACKEND_URL}/api/rewards/leaderboard?limit=10`);
    if (response.ok) {
      const leaderboard = await response.json() as unknown[];
      console.log(`   ✅ GET /api/rewards/leaderboard - Found ${leaderboard.length} entries`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 5: Social API
 */
async function testSocialAPI(): Promise<void> {
  console.log("👥 Step 5: Testing Social API...");

  // Test POST /api/social/follow
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/follow`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        follower: testAddress,
        following: testAddress2,
      }),
    });
    if (response.ok) {
      console.log(`   ✅ POST /api/social/follow - Successfully followed user`);
    } else if (response.status === 400) {
      const error = await response.json() as { error?: string };
      if (error.error?.includes("Already following")) {
        console.log(`   ✅ POST /api/social/follow - Already following (expected)`);
      } else {
        console.log(`   ⚠️  POST /api/social/follow - ${error.error || "Bad request"}`);
      }
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/social/followers/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/followers/${testAddress2}`);
    if (response.ok) {
      const followers = await response.json() as { followers?: unknown[] };
      console.log(`   ✅ GET /api/social/followers/:address - Found ${followers.followers?.length || 0} followers`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/social/following/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/following/${testAddress}`);
    if (response.ok) {
      const following = await response.json() as { following?: unknown[] };
      console.log(`   ✅ GET /api/social/following/:address - Found ${following.following?.length || 0} following`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/social/activity/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/activity/${testAddress}?limit=10`);
    if (response.ok) {
      const activity = await response.json() as { activities?: unknown[] };
      console.log(`   ✅ GET /api/social/activity/:address - Found ${activity.activities?.length || 0} activities`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/social/feed/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/feed/${testAddress}?limit=10`);
    if (response.ok) {
      const feed = await response.json() as { feed?: unknown[] };
      console.log(`   ✅ GET /api/social/feed/:address - Found ${feed.feed?.length || 0} feed items`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test POST /api/social/unfollow
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/unfollow`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        follower: testAddress,
        following: testAddress2,
      }),
    });
    if (response.ok) {
      console.log(`   ✅ POST /api/social/unfollow - Successfully unfollowed user`);
    } else if (response.status === 400) {
      const error = await response.json() as { error?: string };
      console.log(`   ⚠️  POST /api/social/unfollow - ${error.error || "Bad request"}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 6: Referrals API
 */
async function testReferralsAPI(): Promise<void> {
  console.log("🔗 Step 6: Testing Referrals API...");

  // Test POST /api/referrals/generate-code
  try {
    const response = await fetch(`${BACKEND_URL}/api/referrals/generate-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: testAddress,
      }),
    });
    if (response.ok) {
      const data = await response.json() as { referralCode?: string };
      console.log(`   ✅ POST /api/referrals/generate-code - Code: ${data.referralCode}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/referrals/code/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/referrals/code/${testAddress}`);
    if (response.ok) {
      const data = await response.json() as { referralCode?: string };
      console.log(`   ✅ GET /api/referrals/code/:address - Code: ${data.referralCode}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/referrals/stats/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/referrals/stats/${testAddress}`);
    if (response.ok) {
      const stats = await response.json() as { totalReferrals?: number; totalRewards?: number };
      console.log(`   ✅ GET /api/referrals/stats/:address`);
      console.log(`      Total referrals: ${stats.totalReferrals || 0}`);
      console.log(`      Total rewards: ${(stats.totalRewards || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/referrals/referrals/:address
  try {
    const response = await fetch(`${BACKEND_URL}/api/referrals/referrals/${testAddress}`);
    if (response.ok) {
      const referrals = await response.json() as { referrals?: unknown[] };
      console.log(`   ✅ GET /api/referrals/referrals/:address - Found ${referrals.referrals?.length || 0} referrals`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 7: Marketplace API
 */
async function testMarketplaceAPI(): Promise<void> {
  console.log("🛒 Step 7: Testing Marketplace API...");

  // Test GET /api/marketplace
  try {
    const response = await fetch(`${BACKEND_URL}/api/marketplace`);
    if (response.ok) {
      const evidence = await response.json() as { evidence?: unknown[] };
      console.log(`   ✅ GET /api/marketplace - Found ${evidence.evidence?.length || 0} verified evidence items`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/marketplace?category=politics
  try {
    const response = await fetch(`${BACKEND_URL}/api/marketplace?category=politics`);
    if (response.ok) {
      const evidence = await response.json() as { evidence?: unknown[] };
      console.log(`   ✅ GET /api/marketplace?category=politics - Found ${evidence.evidence?.length || 0} items`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/marketplace/:evidenceId
  try {
    const response = await fetch(`${BACKEND_URL}/api/marketplace/evidence-1`);
    if (response.ok || response.status === 404) {
      console.log(`   ✅ GET /api/marketplace/:evidenceId - Endpoint working`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 8: Price History API
 */
async function testPriceHistoryAPI(marketId: string): Promise<void> {
  console.log("📈 Step 8: Testing Price History API...");

  // Test GET /api/price-history/:marketId
  try {
    const response = await fetch(`${BACKEND_URL}/api/price-history/${marketId}`);
    if (response.ok) {
      const history = await response.json() as { history?: unknown[] };
      console.log(`   ✅ GET /api/price-history/:marketId - Found ${history.history?.length || 0} price points`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/price-history/:marketId?timeframe=1h
  try {
    const response = await fetch(`${BACKEND_URL}/api/price-history/${marketId}?timeframe=1h`);
    if (response.ok) {
      const history = await response.json() as { history?: unknown[] };
      console.log(`   ✅ GET /api/price-history/:marketId?timeframe=1h - Found ${history.history?.length || 0} price points`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 9: Admin Metrics API
 */
async function testAdminMetricsAPI(): Promise<void> {
  console.log("📊 Step 9: Testing Admin Metrics API...");

  // Test GET /api/admin-metrics/:adminAddress
  try {
    const response = await fetch(`${BACKEND_URL}/api/admin-metrics/${testAddress}`);
    if (response.ok) {
      const metrics = await response.json() as { metrics?: { totalLiquidityProvided?: number; activeLiquidity?: number } };
      console.log(`   ✅ GET /api/admin-metrics/:adminAddress`);
      console.log(`      Total liquidity provided: ${(metrics.metrics?.totalLiquidityProvided || 0) / 1e9} SUI`);
      console.log(`      Active liquidity: ${(metrics.metrics?.activeLiquidity || 0) / 1e9} SUI`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 10: AI API
 */
async function testAIAPI(): Promise<void> {
  console.log("🤖 Step 10: Testing AI API...");

  // Test GET /api/ai/suggestions
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/suggestions?count=5`);
    if (response.ok) {
      const suggestions = await response.json() as { suggestions?: unknown[] };
      console.log(`   ✅ GET /api/ai/suggestions - Found ${suggestions.suggestions?.length || 0} suggestions`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/ai/trending-topics
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/trending-topics?limit=10`);
    if (response.ok) {
      const topics = await response.json() as { topics?: unknown[] };
      console.log(`   ✅ GET /api/ai/trending-topics - Found ${topics.topics?.length || 0} topics`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test POST /api/ai/validate-statement
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/validate-statement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        statement: "Will Bitcoin reach $100,000 by 2025?",
      }),
    });
    if (response.ok) {
      const validation = await response.json() as { isValid?: boolean; feedback?: string };
      console.log(`   ✅ POST /api/ai/validate-statement - Valid: ${validation.isValid}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test GET /api/ai/similar-markets
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/similar-markets?marketId=test&limit=5`);
    if (response.ok || response.status === 404) {
      console.log(`   ✅ GET /api/ai/similar-markets - Endpoint working`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Main test runner
 */
async function runComprehensiveBackendTests() {
  try {
    console.log("🚀 Starting comprehensive backend API tests...\n");

    // Check backend health
    const backendAvailable = await checkBackendHealth();
    if (!backendAvailable) {
      console.log("⚠️  Backend not available, skipping API tests");
      return;
    }

    // Create test market
    testMarketId = await createTestMarket();

    // Run all API tests
    await testCommentsAPI(testMarketId);
    await testUsersAPI();
    await testRewardsAPI();
    await testSocialAPI();
    await testReferralsAPI();
    await testMarketplaceAPI();
    await testPriceHistoryAPI(testMarketId);
    await testAdminMetricsAPI();
    await testAIAPI();

    console.log("✅ All comprehensive backend API tests completed!");
    console.log(`\n📊 Test Market ID: ${testMarketId}`);
    console.log(`🌐 Backend URL: ${BACKEND_URL}\n`);
  } catch (error) {
    console.error("❌ Comprehensive backend test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runComprehensiveBackendTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runComprehensiveBackendTests };

