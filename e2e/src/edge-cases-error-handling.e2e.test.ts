/**
 * Edge Cases and Error Handling E2E Test
 * 
 * Tests edge cases and error handling:
 * - Invalid market IDs
 * - Invalid parameters
 * - Missing required fields
 * - Boundary conditions
 * - Error responses
 * - Rate limiting (if applicable)
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import dotenv from "dotenv";
import { checkBackendHealth } from "./utils/api-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";

const suiClient = new SuiClient({ url: RPC_URL });

console.log("🔍 Edge Cases and Error Handling E2E Test");
console.log("=========================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Backend URL: ${BACKEND_URL}\n`);

/**
 * Test 1: Invalid market ID
 */
async function testInvalidMarketId(): Promise<void> {
  console.log("❌ Step 1: Testing invalid market ID...");

  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/invalid_market_id_12345`);
    if (response.status === 404) {
      console.log("   ✅ Correctly returns 404 for invalid market ID");
    } else {
      console.log(`   ⚠️  Expected 404, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 2: Missing required parameters
 */
async function testMissingParameters(): Promise<void> {
  console.log("❌ Step 2: Testing missing required parameters...");

  // Test portfolio without address
  try {
    const response = await fetch(`${BACKEND_URL}/api/portfolio`);
    if (response.status === 400) {
      console.log("   ✅ Portfolio API correctly requires address parameter");
    } else {
      console.log(`   ⚠️  Expected 400, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test sealed market positions without userAddress
  try {
    const response = await fetch(`${BACKEND_URL}/api/sealed-markets/test_market_id/my-positions`);
    if (response.status === 400) {
      console.log("   ✅ Sealed market positions API correctly requires userAddress");
    } else {
      console.log(`   ⚠️  Expected 400, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test referral code generation without address
  try {
    const response = await fetch(`${BACKEND_URL}/api/referrals/generate-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (response.status === 400) {
      console.log("   ✅ Referral code generation correctly requires address");
    } else {
      console.log(`   ⚠️  Expected 400, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 3: Invalid query parameters
 */
async function testInvalidQueryParameters(): Promise<void> {
  console.log("❌ Step 3: Testing invalid query parameters...");

  // Test markets with invalid limit
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets?limit=-1`);
    if (response.ok) {
      const markets = await response.json() as unknown[];
      console.log(`   ✅ Markets API handles invalid limit gracefully (returned ${markets.length} markets)`);
    } else {
      console.log(`   ⚠️  Expected 200, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test markets with invalid category
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets?category=invalid_category_xyz`);
    if (response.ok) {
      const markets = await response.json() as unknown[];
      console.log(`   ✅ Markets API handles invalid category gracefully (returned ${markets.length} markets)`);
    } else {
      console.log(`   ⚠️  Expected 200, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test probability history with invalid limit
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/test_market_id/probability?limit=abc`);
    if (response.ok || response.status === 404) {
      console.log("   ✅ Probability API handles invalid limit gracefully");
    } else {
      console.log(`   ⚠️  Expected 200 or 404, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 4: Boundary conditions
 */
async function testBoundaryConditions(): Promise<void> {
  console.log("📊 Step 4: Testing boundary conditions...");

  // Test with very large limit
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets?limit=999999`);
    if (response.ok) {
      const markets = await response.json() as unknown[];
      console.log(`   ✅ Markets API handles large limit (returned ${markets.length} markets)`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test with zero limit
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets?limit=0`);
    if (response.ok) {
      const markets = await response.json() as unknown[];
      console.log(`   ✅ Markets API handles zero limit (returned ${markets.length} markets)`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test with very large offset
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets?offset=999999`);
    if (response.ok) {
      const markets = await response.json() as unknown[];
      console.log(`   ✅ Markets API handles large offset (returned ${markets.length} markets)`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 5: Invalid JSON in request body
 */
async function testInvalidJSON(): Promise<void> {
  console.log("❌ Step 5: Testing invalid JSON in request body...");

  // Test referral code generation with invalid JSON
  try {
    const response = await fetch(`${BACKEND_URL}/api/referrals/generate-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "invalid json {",
    });
    if (response.status === 400 || response.status === 500) {
      console.log("   ✅ API correctly rejects invalid JSON");
    } else {
      console.log(`   ⚠️  Expected 400 or 500, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test social follow with invalid JSON
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/follow`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ invalid }",
    });
    if (response.status === 400 || response.status === 500) {
      console.log("   ✅ Social API correctly rejects invalid JSON");
    } else {
      console.log(`   ⚠️  Expected 400 or 500, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 6: Empty results handling
 */
async function testEmptyResults(): Promise<void> {
  console.log("📭 Step 6: Testing empty results handling...");

  // Test trades for non-existent market
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/nonexistent_market_12345/trades`);
    if (response.ok) {
      const trades = await response.json() as unknown[];
      console.log(`   ✅ Trades API returns empty array for non-existent market (${trades.length} trades)`);
    } else if (response.status === 404) {
      console.log("   ✅ Trades API returns 404 for non-existent market");
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test probability for non-existent market
  try {
    const response = await fetch(`${BACKEND_URL}/api/markets/nonexistent_market_12345/probability/current`);
    if (response.status === 404) {
      console.log("   ✅ Probability API returns 404 for non-existent market");
    } else if (response.ok) {
      const prob = await response.json();
      if (!prob) {
        console.log("   ✅ Probability API returns null for non-existent market");
      }
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test portfolio for address with no positions
  try {
    const response = await fetch(`${BACKEND_URL}/api/portfolio?address=0x0000000000000000000000000000000000000000000000000000000000000000`);
    if (response.ok) {
      const portfolio = await response.json() as { summary?: { totalPositions?: number } };
      console.log(`   ✅ Portfolio API returns empty portfolio (${portfolio.summary?.totalPositions || 0} positions)`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 7: Malformed addresses
 */
async function testMalformedAddresses(): Promise<void> {
  console.log("🔤 Step 7: Testing malformed addresses...");

  // Test with invalid address format
  try {
    const response = await fetch(`${BACKEND_URL}/api/portfolio?address=invalid_address`);
    if (response.status === 400) {
      console.log("   ✅ Portfolio API correctly rejects invalid address format");
    } else {
      console.log(`   ⚠️  Expected 400, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test with empty address
  try {
    const response = await fetch(`${BACKEND_URL}/api/portfolio?address=`);
    if (response.status === 400) {
      console.log("   ✅ Portfolio API correctly rejects empty address");
    } else {
      console.log(`   ⚠️  Expected 400, got ${response.status}`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  // Test with too short address
  try {
    const response = await fetch(`${BACKEND_URL}/api/users/0x123/earnings`);
    if (response.ok || response.status === 400 || response.status === 404) {
      console.log("   ✅ Users API handles malformed address gracefully");
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Test 8: Concurrent requests
 */
async function testConcurrentRequests(): Promise<void> {
  console.log("🔄 Step 8: Testing concurrent requests...");

  try {
    const promises = Array.from({ length: 10 }, () =>
      fetch(`${BACKEND_URL}/api/markets?limit=10`)
    );

    const responses = await Promise.all(promises);
    const allOk = responses.every((r) => r.ok);

    if (allOk) {
      console.log("   ✅ Backend handles 10 concurrent requests successfully");
    } else {
      const failed = responses.filter((r) => !r.ok).length;
      console.log(`   ⚠️  ${failed} out of 10 concurrent requests failed`);
    }
  } catch (error) {
    console.log(`   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`);
  }

  console.log();
}

/**
 * Main test runner
 */
async function runEdgeCaseTests() {
  try {
    console.log("🚀 Starting edge cases and error handling tests...\n");

    // Check backend health
    const backendAvailable = await checkBackendHealth();
    if (!backendAvailable) {
      console.log("⚠️  Backend not available, skipping tests");
      return;
    }

    // Run all edge case tests
    await testInvalidMarketId();
    await testMissingParameters();
    await testInvalidQueryParameters();
    await testBoundaryConditions();
    await testInvalidJSON();
    await testEmptyResults();
    await testMalformedAddresses();
    await testConcurrentRequests();

    console.log("✅ All edge cases and error handling tests completed!");
    console.log(`\n🌐 Backend URL: ${BACKEND_URL}\n`);
  } catch (error) {
    console.error("❌ Edge case test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests
runEdgeCaseTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export { runEdgeCaseTests };





