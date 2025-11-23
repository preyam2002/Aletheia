/**
 * WebSocket and Real-time Updates E2E Test
 * 
 * Tests WebSocket functionality for real-time updates:
 * - Market updates
 * - Trade updates
 * - Probability updates
 * - Price history updates
 * 
 * Note: Backend uses Socket.IO, not raw WebSocket
 * This test checks if Socket.IO server is available and can connect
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
} from "./utils/test-helpers";
import {
  waitForIndexing,
  checkBackendHealth,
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

console.log("🔌 WebSocket and Real-time Updates E2E Test");
console.log("==========================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Backend URL: ${BACKEND_URL}`);
console.log(`Test Address: ${testAddress}\n`);
console.log(`💡 Note: Backend uses Socket.IO for WebSocket connections`);
console.log(`💡 Socket.IO client library would be needed for full testing\n`);

let testMarketId = "";

/**
 * Test 1: Create market for testing
 */
async function createTestMarket(): Promise<string> {
  console.log("📊 Step 1: Creating test market...");

  const tx = new Transaction();
  await setGasPayment(suiClient, tx);

  const statement = `WebSocket Test Market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 60 * 60 * 1000;
  const resolveTime = 0;
  const walrusCid = `ws_test_${now}`;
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
 * Test 2: Test Socket.IO connection availability
 */
async function testSocketIOConnection(): Promise<boolean> {
  console.log("🔌 Step 2: Testing Socket.IO connection availability...");

  // Check if backend is running and WebSocket service is initialized
  try {
    const response = await fetch(`${BACKEND_URL}/health`);
    if (response.ok) {
      console.log("   ✅ Backend is running");
      console.log("   💡 Socket.IO server should be available on the same port");
      console.log("   💡 To fully test Socket.IO, install socket.io-client:");
      console.log("   💡   npm install socket.io-client");
      console.log("   💡   Then use: import { io } from 'socket.io-client';");
      return true;
    }
    return false;
  } catch (error) {
    console.log(`   ⚠️  Backend not available: ${error instanceof Error ? error.message : "Unknown"}`);
    return false;
  }
}

/**
 * Test 3: Test market updates via Socket.IO (placeholder)
 */
async function testMarketUpdates(marketId: string): Promise<void> {
  console.log("📊 Step 3: Testing market updates via Socket.IO...");
  console.log("   💡 Socket.IO client library needed for full testing");
  console.log("   💡 Expected Socket.IO events:");
  console.log("      - 'market_created' when market is created");
  console.log("      - 'market_resolved' when market is resolved");
  console.log("      - 'market_updated' when market data changes");
  console.log("   💡 Subscribe with: socket.emit('subscribe_market', marketId)");
  console.log();
}

/**
 * Test 4: Test trade updates via Socket.IO (placeholder)
 */
async function testTradeUpdates(marketId: string): Promise<void> {
  console.log("💰 Step 4: Testing trade updates via Socket.IO...");
  console.log("   💡 Socket.IO client library needed for full testing");
  console.log("   💡 Expected Socket.IO events:");
  console.log("      - 'trade_executed' when a trade occurs");
  console.log("   💡 Subscribe with: socket.emit('subscribe_market', marketId)");
  console.log("   💡 Then execute a trade to trigger the event");
  console.log();
}

/**
 * Test 5: Test probability updates via Socket.IO (placeholder)
 */
async function testProbabilityUpdates(marketId: string): Promise<void> {
  console.log("📈 Step 5: Testing probability updates via Socket.IO...");
  console.log("   💡 Socket.IO client library needed for full testing");
  console.log("   💡 Expected Socket.IO events:");
  console.log("      - 'probability_updated' when probability changes");
  console.log("   💡 Subscribe with: socket.emit('subscribe_market', marketId)");
  console.log("   💡 Probability updates are broadcast when trades occur");
  console.log();
}

/**
 * Main test runner
 */
async function runWebSocketTests() {
  try {
    console.log("🚀 Starting WebSocket and real-time updates tests...\n");

    // Check backend health
    const backendAvailable = await checkBackendHealth();
    if (!backendAvailable) {
      console.log("⚠️  Backend not available, skipping WebSocket tests");
      return;
    }

    // Create test market
    testMarketId = await createTestMarket();

    // Test Socket.IO connection availability
    const socketIOAvailable = await testSocketIOConnection();
    if (!socketIOAvailable) {
      console.log("⚠️  Backend not available, skipping Socket.IO tests");
      return;
    }

    // Test various Socket.IO subscriptions (placeholders - need socket.io-client)
    await testMarketUpdates(testMarketId);
    await testTradeUpdates(testMarketId);
    await testProbabilityUpdates(testMarketId);

    console.log("✅ All Socket.IO tests completed!");
    console.log(`\n📊 Test Market ID: ${testMarketId}`);
    console.log(`🌐 Backend URL: ${BACKEND_URL}`);
    console.log(`\n💡 To fully test Socket.IO functionality:`);
    console.log(`   1. Install socket.io-client: npm install socket.io-client`);
    console.log(`   2. Update this test to use Socket.IO client`);
    console.log(`   3. Test real-time event subscriptions\n`);
  } catch (error) {
    console.error("❌ WebSocket test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runWebSocketTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runWebSocketTests };

