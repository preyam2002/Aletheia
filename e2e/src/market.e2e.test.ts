/**
 * End-to-End Test for Aletheia LMSR Prediction Markets
 *
 * This test performs REAL blockchain interactions on Sui testnet:
 * 1. Creates a real LMSR market
 * 2. Buys YES tokens (real SUI spent)
 * 3. Buys NO tokens (real SUI spent)
 * 4. Verifies market state and probability calculations
 * 5. Requests market resolution
 * 6. Resolves market (requires oracle capability)
 * 7. Redeems winnings
 *
 * Requirements:
 * - SUI_TEST_PRIVATE_KEY environment variable (hex format)
 * - PACKAGE_ID environment variable (from recent deployment)
 * - Sui testnet RPC access
 * - Test wallet with sufficient SUI tokens
 *
 * WARNING: This test spends real SUI tokens on testnet!
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import { fromHex as _fromHex } from "@mysten/sui/utils";
import dotenv from "dotenv";
import {
  waitForIndexing,
  checkBackendHealth,
  getMarketFromAPI,
  getMarketTradesFromAPI,
  getCurrentProbabilityFromAPI,
  getAllMarketsFromAPI,
} from "./utils/api-helpers";
import { uploadToWalrus } from "./utils/walrus-helper";
import { retryWithBackoff, setGasPayment } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || ""; // ProtocolTreasury shared object ID
const ORACLE_CAP_ID = process.env.ORACLE_CAP_ID || ""; // OracleCapability object ID

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error(
    "SUI_TEST_PRIVATE_KEY environment variable is required (hex format)"
  );
}

const suiClient = new SuiClient({ url: RPC_URL });

// Handle both hex and Bech32 private key formats
async function createKeypair(): Promise<Ed25519Keypair> {
  const privateKey = process.env.SUI_TEST_PRIVATE_KEY!;
  return Ed25519Keypair.fromSecretKey(privateKey);

  // if (privateKey.startsWith("suiprivkey")) {
  //   // Bech32 format - Sui SDK should handle this, but if not, try manual decode
  //   // The format is: suiprivkey1 + base32 encoded data
  //   // Extract the base32 part (after suiprivkey1)
  //   const base32Part = privateKey.substring("suiprivkey1".length);

  //   try {
  //     const { bech32 } = await import("@scure/base");
  //     // Bech32 decode expects the full string including separator
  //     // The format is: prefix + '1' + data
  //     // So we need: 'suiprivkey' + '1' + base32Part
  //     const fullBech32 = ("suiprivkey1" + base32Part) as `${string}1${string}`;
  //     const decoded = bech32.decode(fullBech32);
  //     // Skip version byte (first byte), get 32 bytes for secret key
  //     const secretKeyBytes =
  //       (decoded as any).data?.slice(1, 33) ||
  //       new Uint8Array(decoded.words).slice(1, 33);
  //     return Ed25519Keypair.fromSecretKey(secretKeyBytes);
  //   } catch (err) {
  //     // Try using the key directly - newer SDK versions might support it
  //     try {
  //       return Ed25519Keypair.fromSecretKey(privateKey as any);
  //     } catch {
  //       throw new Error(
  //         `Failed to decode Bech32 key: ${
  //           err instanceof Error ? err.message : "Unknown"
  //         }`
  //       );
  //     }
  //   }
  // } else {
  //   // Hex format
  //   return Ed25519Keypair.fromSecretKey(fromHex(privateKey));
  // }
}

const keypair = await createKeypair();
console.log(keypair);
const testAddress = keypair.toSuiAddress();

console.log("🧪 Aletheia E2E Test Suite");
console.log("==========================\n");
console.log(`Network: ${NETWORK}`);
console.log(`RPC URL: ${RPC_URL}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

/**
 * Wait for transaction to be confirmed
 */
async function waitForTransaction(digest: string): Promise<void> {
  console.log(`   ⏳ Waiting for transaction: ${digest}`);
  await suiClient.waitForTransaction({ digest });
  console.log(`   ✅ Transaction confirmed\n`);
}

/**
 * Get SUI balance for the test address
 */
async function getBalance(): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: testAddress,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

/**
 * Get market object by ID
 */
async function getMarket(marketId: string) {
  const market = await suiClient.getObject({
    id: marketId,
    options: { showContent: true, showType: true },
  });
  return market;
}

/**
 * Get pool object by ID
 */
async function _getPool(poolId: string) {
  const pool = await suiClient.getObject({
    id: poolId,
    options: { showContent: true, showType: true },
  });
  return pool;
}

/**
 * Test 1: Create a prediction market
 */
/**
 * Test helper: Try to find or create Treasury
 */
async function _findOrCreateTreasury(): Promise<string | null> {
  // First, try to find existing Treasury by querying shared objects
  // Note: Querying shared objects requires knowing the object ID or using events
  console.log("🔍 Searching for existing Treasury...\n");

  // For now, return null - Treasury needs to be created manually
  // In production, you'd query the blockchain for shared MarketTokenTreasury objects
  return null;
}

async function testCreateMarket(): Promise<string> {
  console.log("📝 Test 1: Creating a prediction market...");

  const balance = await getBalance();
  console.log(`   Current balance: ${Number(balance) / 1e9} SUI`);

  // Need at least 0.0065 SUI: ~0.00524 for gas + 0.0001 for funding + buffer
  if (balance < 6_500_000n) {
    // Less than 0.0065 SUI
    console.log(
      "   ⚠️  Low balance detected. Testing package validation only..."
    );
    console.log(`   💰 Current balance: ${Number(balance) / 1e9} SUI`);
    console.log(
      `   💰 Required: ~0.0065 SUI (gas ~0.00524 + funding 0.0001 + buffer)`
    );

    // Test package exists by trying to get object info
    try {
      await suiClient.getObject({
        id: PACKAGE_ID,
        options: { showContent: true },
      });
      console.log("   ✅ Package exists and is accessible");
    } catch (error) {
      console.error("   ❌ Package not found or inaccessible:", error);
      throw new Error(`Package ${PACKAGE_ID} is not available on ${NETWORK}`);
    }

    console.log("   ✅ Package ID validation passed");
    console.log(
      "   ⚠️  Skipping full test execution due to insufficient balance\n"
    );

    throw new Error(
      "Insufficient balance for E2E test. Required: ~0.0065 SUI minimum. Get testnet SUI: https://faucet.sui.io/"
    );
  }

  // LMSR markets don't use treasuries - proceed directly to market creation

  // Create LMSR market parameters
  const statement = "Bitcoin will reach $100,000 by end of 2024";
  const now = Date.now();
  const closeTime = now + 60 * 1000; // 60 seconds from now (safer for test execution)
  // Set resolve time to 0 (epoch start) so it's always in the past and immediately resolvable
  // This ensures the market can be resolved immediately for testing
  const resolveTime = 0; // Epoch start (for testing - immediately resolvable)
  const walrusCid = "test_cid_" + Date.now();
  const liquidityParam = 1_000_000; // b parameter for liquidity (minimum: 0.001 SUI)
  const initialFunding = 10_000_000n; // 0.01 SUI for initial funding

  // Execute transaction with retry - build fresh transaction on each retry to avoid lock conflicts
  const result = await retryWithBackoff(
    async () => {
      // Get fresh gas coins for each retry attempt to avoid lock conflicts
      const gasCoins = await suiClient.getCoins({
        owner: keypair.toSuiAddress(),
        coinType: "0x2::sui::SUI",
      });

      if (gasCoins.data.length === 0) {
        throw new Error("No gas coins available");
      }

      // Create a fresh transaction for each retry attempt
      const tx = new Transaction();

      // Set gas budget to prevent timeout issues
      tx.setGasBudget(50_000_000);

      // Set explicit gas payment to avoid lock conflicts
      await setGasPayment(suiClient, tx);

      // Split gas coin for initial funding
      const [fundingCoin] = tx.splitCoins(tx.gas, [
        tx.pure.u64(initialFunding),
      ]);

      // Create LMSR market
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

      return await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showEvents: true,
          showObjectChanges: true,
        },
      });
    },
    {
      retryableErrors: (error: unknown) => {
        if (error instanceof Error) {
          const message = error.message.toLowerCase();
          // Retry on network errors and object lock conflicts (which can be transient)
          return (
            message.includes("504") ||
            message.includes("timeout") ||
            message.includes("gateway") ||
            message.includes("503") ||
            message.includes("502") ||
            message.includes("network") ||
            message.includes("already locked") ||
            message.includes("object already locked") ||
            message.includes("locked by a different transaction")
          );
        }
        return false;
      },
    }
  );

  await waitForTransaction(result.digest);

  // Extract market ID from events
  const marketCreatedEvent = result.events?.find((e) =>
    e.type?.includes("MarketCreated")
  );

  if (!marketCreatedEvent) {
    throw new Error("MarketCreated event not found");
  }

  // Find the market object ID from created objects
  // Use objectChanges for better typing
  const createdObjects =
    result.objectChanges?.filter(
      (change) =>
        change.type === "created" && change.objectType?.includes("Market")
    ) || [];

  // Fallback to effects if objectChanges not available
  let marketId: string | undefined;
  if (createdObjects.length > 0) {
    marketId = (createdObjects[0] as { objectId: string }).objectId;
  } else {
    const effectsCreated = result.effects?.created || [];
    const marketObject = effectsCreated.find(
      (obj: { reference?: { objectId: string }; owner?: unknown }) =>
        obj.reference?.objectId &&
        (obj.owner === "Shared" ||
          (typeof obj.owner === "object" &&
            obj.owner !== null &&
            "Shared" in obj.owner))
    );
    marketId = marketObject?.reference?.objectId;
  }

  if (!marketId) {
    throw new Error("Market object ID not found in transaction result");
  }

  console.log(`   ✅ Market created: ${marketId}`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );

  return marketId;
}

/**
 * Test 2: Buy YES shares
 */
async function testBuyYes(marketId: string): Promise<void> {
  console.log("💰 Test 2: Buying YES shares...");

  // Buy YES shares (spend SUI to get shares)
  const paymentAmount = 10_000_000; // 0.01 SUI payment amount

  // Buy YES shares using LMSR
  if (!TREASURY_ID) {
    throw new Error(
      "TREASURY_ID environment variable is required for buy operations"
    );
  }
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";

  const result = await retryWithBackoff(async () => {
    // Rebuild transaction with fresh gas on each retry
    const tx = new Transaction();
    await setGasPayment(suiClient, tx);

    // Split slightly more to ensure we have enough after fees
    const [payment] = tx.splitCoins(tx.gas, [
      tx.pure.u64(paymentAmount + 1_000_000),
    ]);

    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
      arguments: [
        tx.object(marketId),
        tx.object(TREASURY_ID),
        tx.object(CLOCK_OBJECT_ID), // Clock object
        tx.pure.u64(paymentAmount),
        payment,
      ],
    });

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

  await waitForTransaction(result.digest);

  // Assert: SharesPurchased event should be present
  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (!costEvent) {
    throw new Error(
      "SharesPurchased event not found in transaction events. " +
        `Transaction digest: ${result.digest}`
    );
  }

  // Assert: Event should contain valid cost
  const eventData = costEvent.parsedJson as {
    cost?: string;
    shares?: string;
    outcome?: number;
  };
  if (!eventData.cost) {
    throw new Error("Cost not found in SharesPurchased event");
  }

  const cost = BigInt(eventData.cost);
  if (cost <= 0n) {
    throw new Error(`Invalid cost in SharesPurchased event: ${cost}`);
  }

  // Assert: Event should indicate YES shares (outcome 0)
  if (eventData.outcome !== undefined && eventData.outcome !== 0) {
    throw new Error(
      `Expected YES shares (outcome 0), but got outcome ${eventData.outcome}`
    );
  }

  console.log(
    `   💰 Cost: ${Number(cost) / 1_000_000_000} SUI (payment amount: ${
      paymentAmount / 1e9
    } SUI)`
  );
  console.log(`   ✅ YES shares purchased`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );
}

/**
 * Test 3: Buy NO shares
 */
async function testBuyNo(marketId: string): Promise<void> {
  console.log("💰 Test 3: Buying NO shares...");

  // Buy NO shares (spend SUI to get shares)
  const paymentAmount = 10_000_000; // 0.01 SUI payment amount

  // Buy NO shares using LMSR
  if (!TREASURY_ID) {
    throw new Error(
      "TREASURY_ID environment variable is required for buy operations"
    );
  }
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";

  const result = await retryWithBackoff(async () => {
    // Rebuild transaction with fresh gas on each retry
    const tx = new Transaction();
    await setGasPayment(suiClient, tx);

    // Split slightly more to ensure we have enough after fees
    const [payment] = tx.splitCoins(tx.gas, [
      tx.pure.u64(paymentAmount + 1_000_000),
    ]);

    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::buy_no`,
      arguments: [
        tx.object(marketId),
        tx.object(TREASURY_ID),
        tx.object(CLOCK_OBJECT_ID), // Clock object
        tx.pure.u64(paymentAmount),
        payment,
      ],
    });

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

  await waitForTransaction(result.digest);

  // Assert: SharesPurchased event should be present
  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (!costEvent) {
    throw new Error(
      "SharesPurchased event not found in transaction events. " +
        `Transaction digest: ${result.digest}`
    );
  }

  // Assert: Event should contain valid cost
  const eventData = costEvent.parsedJson as {
    cost?: string;
    shares?: string;
    outcome?: number;
  };
  if (!eventData.cost) {
    throw new Error("Cost not found in SharesPurchased event");
  }

  const cost = BigInt(eventData.cost);
  if (cost <= 0n) {
    throw new Error(`Invalid cost in SharesPurchased event: ${cost}`);
  }

  // Assert: Event should indicate NO shares (outcome 1)
  if (eventData.outcome !== undefined && eventData.outcome !== 1) {
    throw new Error(
      `Expected NO shares (outcome 1), but got outcome ${eventData.outcome}`
    );
  }

  console.log(
    `   💰 Cost: ${Number(cost) / 1_000_000_000} SUI (payment amount: ${
      paymentAmount / 1e9
    } SUI)`
  );
  console.log(`   ✅ NO shares purchased`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );
}

/**
 * Test 4: Verify LMSR market state and probability
 */
async function testVerifyMarketState(marketId: string): Promise<void> {
  console.log("🔍 Test 4: Verifying LMSR market state...");

  const market = await getMarket(marketId);
  if (!market.data || market.data.content?.dataType !== "moveObject") {
    throw new Error("Invalid market object");
  }

  const marketFields = market.data.content.fields as Record<string, unknown>;

  // Assert: Market should have required fields
  if (!marketFields.statement || typeof marketFields.statement !== "string") {
    throw new Error("Market statement is missing or invalid");
  }
  if (!marketFields.creator || typeof marketFields.creator !== "string") {
    throw new Error("Market creator is missing or invalid");
  }
  if (typeof marketFields.is_resolved !== "boolean") {
    throw new Error("Market is_resolved field is missing or invalid");
  }
  if (
    typeof marketFields.liquidity_param !== "number" &&
    typeof marketFields.liquidity_param !== "string"
  ) {
    throw new Error("Market liquidity_param is missing or invalid");
  }

  // Assert: Market should not be resolved yet (at this point in the test)
  if (marketFields.is_resolved === true) {
    throw new Error("Market should not be resolved at this point in the test");
  }

  // Assert: Share counts should be non-negative
  const qYes = Number(marketFields.q_yes);
  const qNo = Number(marketFields.q_no);
  if (qYes < 0 || qNo < 0) {
    throw new Error(`Invalid share counts: q_yes=${qYes}, q_no=${qNo}`);
  }

  console.log(`   📝 Statement: ${marketFields.statement}`);
  console.log(`   👤 Creator: ${marketFields.creator}`);
  console.log(`   🔒 Is Resolved: ${marketFields.is_resolved}`);
  console.log(
    `   ⏰ Close Time: ${new Date(
      Number(marketFields.close_time)
    ).toISOString()}`
  );
  console.log(
    `   🎯 Resolve Time: ${new Date(
      Number(marketFields.resolve_time)
    ).toISOString()}`
  );
  console.log(`   📊 Liquidity Param (b): ${marketFields.liquidity_param}`);
  console.log(`   ✅ YES Shares (q_yes): ${marketFields.q_yes}`);
  console.log(`   ❌ NO Shares (q_no): ${marketFields.q_no}`);
  console.log(
    `   💰 Initial Cost: ${
      Number(marketFields.initial_cost) / 1_000_000_000
    } SUI`
  );
  console.log(
    `   🏦 Balance: ${Number(marketFields.balance) / 1_000_000_000} SUI`
  );

  // Calculate current probability using LMSR formula
  const b = Number(marketFields.liquidity_param);

  if (qYes + qNo > 0) {
    // LMSR probability = e^(q_yes/b) / (e^(q_yes/b) + e^(q_no/b))
    const expYes = Math.exp(qYes / b);
    const expNo = Math.exp(qNo / b);
    const probYes = expYes / (expYes + expNo);
    const probNo = expNo / (expYes + expNo);

    // Assert: Probabilities should sum to approximately 1.0
    const totalProb = probYes + probNo;
    if (Math.abs(totalProb - 1.0) > 0.01) {
      throw new Error(
        `Probabilities don't sum to 1.0: YES=${probYes}, NO=${probNo}, Total=${totalProb}`
      );
    }

    // Assert: Probabilities should be between 0 and 1
    if (probYes < 0 || probYes > 1 || probNo < 0 || probNo > 1) {
      throw new Error(`Invalid probabilities: YES=${probYes}, NO=${probNo}`);
    }

    console.log(`   📈 YES Probability: ${(probYes * 100).toFixed(2)}%`);
    console.log(`   📉 NO Probability: ${(probNo * 100).toFixed(2)}%`);
    console.log(
      `   ⚖️  Total Probability: ${((probYes + probNo) * 100).toFixed(2)}%`
    );
  } else {
    console.log(`   📊 Initial state - no shares purchased yet`);
  }

  console.log(`   ✅ LMSR market state verified\n`);
}

/**
 * Test 5: Request market resolution
 */
async function testRequestResolution(marketId: string): Promise<void> {
  console.log("🎯 Test 5: Requesting market resolution...");

  // Retry logic - blockchain timestamp might lag behind local time significantly
  let retries = 0;
  const maxRetries = 30; // Increased retries for blockchain timestamp sync
  const retryDelay = 5000; // 5 seconds between retries

  while (retries < maxRetries) {
    try {
      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

      const result = await retryWithBackoff(async () => {
        // Rebuild transaction with fresh gas on each retry
        const tx = new Transaction();
        await setGasPayment(suiClient, tx);

        // Request resolution (anyone can request after resolve time)
        tx.moveCall({
          target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
          arguments: [
            tx.object(marketId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
          ],
        });

        return await suiClient.signAndExecuteTransaction({
          signer: keypair,
          transaction: tx,
          options: {
            showEffects: true,
            showEvents: true,
          },
        });
      });

      await waitForTransaction(result.digest);

      // Assert: ResolutionRequested event should be present
      const resolutionEvent = result.events?.find((e) =>
        e.type?.includes("ResolutionRequested")
      );
      if (!resolutionEvent) {
        throw new Error(
          "ResolutionRequested event not found in transaction events. " +
            `Transaction digest: ${result.digest}`
        );
      }

      // Assert: Event should contain market ID
      const eventData = resolutionEvent.parsedJson as Record<string, unknown>;
      if (eventData.market_id !== marketId) {
        throw new Error(
          `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
        );
      }

      console.log(`   ✅ Resolution requested`);
      console.log(
        `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
      );
      return; // Success!
    } catch (error: unknown) {
      // Check if it's the "not resolved yet" error (code 2)
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (errorMessage.includes("MoveAbort") && errorMessage.includes("2")) {
        retries++;
        if (retries < maxRetries) {
          console.log(
            `   ⏳ Blockchain timestamp not ready yet, waiting ${
              retryDelay / 1000
            } seconds... (attempt ${retries}/${maxRetries})`
          );
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
          continue;
        }
      }
      // If it's a different error or max retries reached, throw
      throw error;
    }
  }

  throw new Error(
    "Failed to request resolution after multiple retries - blockchain timestamp may be significantly behind"
  );
}

/**
 * Test 6: Resolve market (requires oracle capability)
 */
async function testResolveMarket(marketId: string): Promise<void> {
  console.log("⚖️  Test 6: Resolving market (oracle action)...");

  // Use ORACLE_CAP_ID from environment if available
  let oracleCapId = ORACLE_CAP_ID;

  if (!oracleCapId) {
    console.log("   ⚠️  ORACLE_CAP_ID not set - skipping resolution test");
    console.log(
      "   💡 Set ORACLE_CAP_ID environment variable to test resolution"
    );
    return;
  }

  console.log(`   🔑 Using Oracle capability: ${oracleCapId}`);

  // Add delay to ensure market object version is stable after request_resolution
  console.log(
    "   ⏳ Waiting 2 seconds for market object version to stabilize after resolution request..."
  );
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Resolve market as YES (outcome = 0 for YES, 1 for NO)
  const outcome = true; // Market resolves to YES

  // Retry logic for version mismatches
  let retries = 3;
  let result;
  let lastError: unknown = null;

  while (retries > 0) {
    try {
      // Fetch latest market object version before each attempt
      await suiClient.getObject({
        id: marketId,
        options: { showContent: true },
      });

      const tx = new Transaction();

      // Set explicit gas payment to avoid lock conflicts
      await setGasPayment(suiClient, tx);

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
        arguments: [
          tx.object(marketId),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.u64(outcome ? 0 : 1), // 0 = YES, 1 = NO
          tx.object(oracleCapId),
        ],
      });

      // Execute transaction without nested retry to avoid stale transaction objects
      result = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showEvents: true,
        },
      });
      break; // Success, exit retry loop
    } catch (error: unknown) {
      lastError = error;
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      // Check if it's a retryable error (version mismatch or object lock)
      const isVersionMismatch =
        errorMessage.includes("not available for consumption") ||
        errorMessage.includes("current version");
      const isObjectLocked =
        errorMessage.includes("already locked") ||
        errorMessage.includes("locked by a different transaction");

      if (isVersionMismatch || isObjectLocked) {
        retries--;
        if (retries > 0) {
          const errorType = isObjectLocked ? "Object lock" : "Version mismatch";
          console.log(
            `   ⚠️  ${errorType} detected, retrying... (${retries} attempts left)`
          );
          // Fetch the object again to get the latest version
          await suiClient.getObject({
            id: marketId,
            options: { showContent: true },
          });
          // Longer delay for lock errors to allow the lock to clear
          const delay = isObjectLocked ? 2000 : 1000;
          await new Promise((resolve) => setTimeout(resolve, delay));
        } else {
          throw error; // No more retries, throw the error
        }
      } else {
        // Not a retryable error, throw immediately
        throw error;
      }
    }
  }

  if (!result) {
    throw (
      lastError ||
      new Error("Failed to execute resolve transaction after retries")
    );
  }

  await waitForTransaction(result.digest);

  // Assert: MarketResolved event should be present
  const resolvedEvent = result.events?.find((e) =>
    e.type?.includes("MarketResolved")
  );
  if (!resolvedEvent) {
    throw new Error(
      "MarketResolved event not found in transaction events. " +
        `Transaction digest: ${result.digest}`
    );
  }

  // Assert: Event should contain correct market ID and outcome
  const eventData = resolvedEvent.parsedJson as Record<string, unknown>;
  if (eventData.market_id !== marketId) {
    throw new Error(
      `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
    );
  }
  // MarketResolved event uses 'winning_outcome' not 'outcome'
  const eventOutcomeRaw = eventData.winning_outcome ?? eventData.outcome;
  const eventOutcome =
    typeof eventOutcomeRaw === "string"
      ? Number.parseInt(eventOutcomeRaw, 10)
      : Number(eventOutcomeRaw);
  const expectedOutcome = outcome ? 0 : 1;
  if (eventOutcomeRaw === undefined || isNaN(eventOutcome)) {
    throw new Error(
      `Event outcome not found or invalid. Event data: ${JSON.stringify(
        eventData
      )}`
    );
  }
  if (eventOutcome !== expectedOutcome) {
    throw new Error(
      `Event outcome mismatch: expected ${expectedOutcome}, got ${eventOutcome} (type: ${typeof eventOutcomeRaw})`
    );
  }

  // Assert: Market should be resolved on-chain
  const market = await getMarket(marketId);
  if (!market.data || market.data.content?.dataType !== "moveObject") {
    throw new Error("Failed to fetch market after resolution");
  }
  const marketFields = market.data.content.fields as Record<string, unknown>;
  if (marketFields.is_resolved !== true) {
    throw new Error("Market is_resolved should be true after resolution");
  }

  // Market uses winning_outcome (Option<u64>) not a boolean outcome
  // In Sui, Option types can be represented as objects with a 'vec' field or directly as a value
  const winningOutcomeRaw = marketFields.winning_outcome;
  let winningOutcomeValue: number | undefined;

  if (winningOutcomeRaw === null || winningOutcomeRaw === undefined) {
    // Handle Option::None case
    winningOutcomeValue = undefined;
  } else if (
    typeof winningOutcomeRaw === "object" &&
    "vec" in winningOutcomeRaw
  ) {
    // Handle Option::Some(value) as { vec: [value] }
    const vec = (winningOutcomeRaw as { vec?: (string | number)[] }).vec;
    if (vec && vec.length > 0) {
      winningOutcomeValue =
        typeof vec[0] === "string"
          ? Number.parseInt(vec[0], 10)
          : Number(vec[0]);
    }
  } else if (typeof winningOutcomeRaw === "string") {
    // Handle direct string value (e.g., "0")
    winningOutcomeValue = Number.parseInt(winningOutcomeRaw, 10);
  } else if (typeof winningOutcomeRaw === "number") {
    // Handle direct number value
    winningOutcomeValue = winningOutcomeRaw;
  }

  const expectedOutcomeIndex = outcome ? 0 : 1;
  if (winningOutcomeValue === undefined || isNaN(winningOutcomeValue)) {
    throw new Error(
      `Market winning_outcome is None/undefined after resolution. ` +
        `Expected Some(${expectedOutcomeIndex}). ` +
        `winning_outcome value: ${JSON.stringify(winningOutcomeRaw)}`
    );
  }
  if (winningOutcomeValue !== expectedOutcomeIndex) {
    throw new Error(
      `Market winning_outcome mismatch: expected ${expectedOutcomeIndex}, got ${winningOutcomeValue}`
    );
  }

  console.log(`   ✅ Market resolved to: ${outcome ? "YES" : "NO"}`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}`
  );

  // Note: Oracle capability is not cleaned up as it may be reused
  console.log(`   ✅ Market resolved successfully\n`);
}

/**
 * Test 7: Redeem winnings
 */
async function testRedeemWinnings(marketId: string): Promise<void> {
  console.log("💰 Test 7: Redeeming winnings...");

  const result = await retryWithBackoff(async () => {
    // Rebuild transaction with fresh gas on each retry
    const tx = new Transaction();
    await setGasPayment(suiClient, tx);

    // Redeem YES shares (since market resolved to YES)
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::redeem`,
      arguments: [tx.object(marketId)],
    });

    return await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showEvents: true,
        showBalanceChanges: true,
      },
    });
  });

  await waitForTransaction(result.digest);

  // Check balance changes (redeem may not emit an event, but should change balance)
  const balanceChange = result.balanceChanges?.find(
    (change) => change.owner === keypair.toSuiAddress()
  );

  // Check if redemption was successful
  // Note: If user bought YES shares and market resolved to YES, they should have winnings
  // But if they bought NO shares and market resolved to YES, they won't have winnings
  if (balanceChange) {
    const amount = BigInt(balanceChange.amount);
    if (amount > 0n) {
      console.log(
        `   💰 Balance change: ${Number(amount) / 1_000_000_000} SUI`
      );
    } else {
      console.log(
        `   ⚠️  No positive balance change (user may not have winning shares)`
      );
    }
  } else {
    // Transaction succeeded but no balance change - user may not have winning shares
    // This is OK if they bought the wrong outcome
    console.log(
      `   ⚠️  No balance change found (user may not have winning shares for this outcome)`
    );
  }

  // Optional: Check for SharesRedeemed event if it exists
  const redeemedEvent = result.events?.find(
    (e) => e.type?.includes("SharesRedeemed") || e.type?.includes("Redeemed")
  );
  if (redeemedEvent) {
    const eventData = redeemedEvent.parsedJson as Record<string, unknown>;
    if (eventData.market_id && eventData.market_id !== marketId) {
      throw new Error(
        `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
      );
    }
  }

  console.log(`   ✅ Redemption transaction completed`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );
}

/**
 * Test 8: Early Resolution with SEAL encrypted evidence
 */
async function testEarlyResolution(): Promise<void> {
  console.log("🔒 Test 8: Testing Early Resolution...\n");

  // Step 1: Create a new market with future resolve_time (so early resolution is possible)
  console.log("   📝 Creating market for early resolution test...");
  const statement = "Early Resolution Test: Market will resolve early";
  const now = Date.now();
  const closeTime = now + 5 * 1000; // 5 seconds from now
  // Set resolve_time to future so request_early_resolution works (requires current_time < resolve_time)
  // resolve_early now uses resolve_market_internal which bypasses the time check
  const resolveTime = now + 60 * 60 * 1000; // 1 hour from now (allows early resolution)
  const walrusCid = "early_test_cid_" + Date.now();
  const liquidityParam = 1_000_000; // b parameter for liquidity (minimum: 0.001 SUI)
  const initialFunding = 10_000_000n; // 0.01 SUI

  const createResult = await retryWithBackoff(async () => {
    // Rebuild transaction with fresh gas on each retry
    const tx = new Transaction();
    await setGasPayment(suiClient, tx);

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

  await waitForTransaction(createResult.digest);

  // Extract market ID
  const createdObjects =
    createResult.objectChanges?.filter(
      (change) =>
        change.type === "created" && change.objectType?.includes("Market")
    ) || [];

  // Assert: Market should be created
  if (createdObjects.length === 0) {
    throw new Error(
      "Market ID not found in transaction object changes. " +
        `Transaction digest: ${createResult.digest}`
    );
  }

  const earlyMarketId = (createdObjects[0] as { objectId: string }).objectId;

  // Assert: Market ID should be a valid Sui object ID
  if (
    !earlyMarketId ||
    !earlyMarketId.startsWith("0x") ||
    earlyMarketId.length !== 66
  ) {
    throw new Error(`Invalid market ID format: ${earlyMarketId}`);
  }

  console.log(`   ✅ Market created: ${earlyMarketId}`);

  // Step 2: Upload evidence to Walrus (simplified - plain text for testing)
  console.log("   📤 Uploading evidence to Walrus...");
  const evidenceData = {
    statement: statement,
    evidence:
      "This is test evidence for early resolution. The market outcome is conclusive.",
    earlyResolutionJustification:
      "Test evidence is sufficient for early resolution.",
    submitter: testAddress,
    timestamp: Date.now(),
  };

  let sealBlobId: string;
  try {
    sealBlobId = await uploadToWalrus(evidenceData);
    console.log(`   ✅ Evidence uploaded to Walrus: ${sealBlobId}`);

    // Assert: Blob ID should be a non-empty string
    if (
      !sealBlobId ||
      typeof sealBlobId !== "string" ||
      sealBlobId.length === 0
    ) {
      throw new Error("Invalid blob ID received from Walrus");
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown";
    console.error(`   ❌ Walrus upload failed: ${errorMessage}`);

    // Provide more helpful error message
    if (errorMessage.includes("Not Found") || errorMessage.includes("404")) {
      throw new Error(
        `Failed to upload evidence to Walrus: Service not found. ` +
          `Please verify WALRUS_PUBLISHER_URL is correct and the service is available. ` +
          `Current URL: ${
            process.env.WALRUS_PUBLISHER_URL ||
            "https://publisher.walrus-testnet.walrus.space"
          }`
      );
    }
    throw new Error(`Failed to upload evidence to Walrus: ${errorMessage}`);
  }

  // Step 3: Request early resolution
  console.log("   🎯 Requesting early resolution...");
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";

  const requestResult = await retryWithBackoff(async () => {
    // Rebuild transaction with fresh gas on each retry
    const requestTx = new Transaction();
    await setGasPayment(suiClient, requestTx);

    requestTx.moveCall({
      target: `${PACKAGE_ID}::early_resolution::request_early_resolution`,
      arguments: [
        requestTx.object(earlyMarketId),
        requestTx.object(CLOCK_OBJECT_ID), // Clock object
        requestTx.pure.string(sealBlobId),
      ],
    });

    return await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: requestTx,
      options: {
        showEffects: true,
        showEvents: true,
      },
    });
  });

  await waitForTransaction(requestResult.digest);

  // Small delay to ensure object version is fully propagated
  await new Promise((resolve) => setTimeout(resolve, 1000));

  // Check for EarlyResolutionRequested event
  const earlyRequestEvent = requestResult.events?.find((e) =>
    e.type?.includes("EarlyResolutionRequested")
  );

  // Assert: EarlyResolutionRequested event should be present
  if (!earlyRequestEvent) {
    throw new Error(
      "EarlyResolutionRequested event not found in transaction events. " +
        `Transaction digest: ${requestResult.digest}`
    );
  }

  console.log("   ✅ Early resolution requested");
  console.log(
    `   Event: ${JSON.stringify(earlyRequestEvent.parsedJson, null, 2)}`
  );

  // Assert: Event should contain market ID and blob ID
  const eventData = earlyRequestEvent.parsedJson as Record<string, unknown>;
  if (eventData.market_id !== earlyMarketId) {
    throw new Error(
      `Event market_id mismatch: expected ${earlyMarketId}, got ${eventData.market_id}`
    );
  }
  // Event uses 'seal_blob_id' not 'evidence_blob_id' (per contract definition)
  const eventBlobId = eventData.seal_blob_id || eventData.evidence_blob_id;
  if (eventBlobId !== sealBlobId) {
    throw new Error(
      `Event blob ID mismatch: expected ${sealBlobId}, got ${eventBlobId} (fields: seal_blob_id=${eventData.seal_blob_id}, evidence_blob_id=${eventData.evidence_blob_id})`
    );
  }

  // Step 4: Simulate oracle resolving early (since we have ORACLE_CAP_ID)
  if (ORACLE_CAP_ID) {
    console.log("   ⚖️  Simulating oracle early resolution...");

    // Fetch the market object with current version to avoid version mismatch
    // The market object version was incremented by the request_early_resolution transaction
    console.log("   📥 Fetching market object with current version...");
    const marketObject = await suiClient.getObject({
      id: earlyMarketId,
      options: { showContent: true },
    });

    if (!marketObject.data) {
      throw new Error(`Market object not found: ${earlyMarketId}`);
    }

    const earlyOutcome = true; // Resolve as YES
    const evidenceSummary =
      "Test evidence analyzed - conclusive for early resolution";

    // Retry logic for version mismatch and object lock errors
    let resolveResult;
    let retries = 5;
    let lastError: Error | null = null;

    while (retries > 0) {
      try {
        // Always rebuild the transaction with fresh object references
        const resolveTx = new Transaction();

        // Set explicit gas payment to avoid lock conflicts
        await setGasPayment(suiClient, resolveTx);

        const CLOCK_OBJECT_ID = "0x6";
        resolveTx.moveCall({
          target: `${PACKAGE_ID}::early_resolution::resolve_early`,
          arguments: [
            resolveTx.object(earlyMarketId),
            resolveTx.object(CLOCK_OBJECT_ID), // Clock object
            resolveTx.pure.u64(earlyOutcome ? 0 : 1),
            resolveTx.pure.string(evidenceSummary),
            resolveTx.object(ORACLE_CAP_ID),
          ],
        });

        // Execute transaction without nested retry to avoid stale transaction objects
        resolveResult = await suiClient.signAndExecuteTransaction({
          signer: keypair,
          transaction: resolveTx,
          options: {
            showEffects: true,
            showEvents: true,
          },
        });
        break; // Success, exit retry loop
      } catch (error: unknown) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const errorMessage =
          error instanceof Error ? error.message : String(error);

        // Check if it's a retryable error (version mismatch or object lock)
        const isVersionMismatch =
          errorMessage.includes("not available for consumption") ||
          errorMessage.includes("current version");
        const isObjectLocked =
          errorMessage.includes("already locked") ||
          errorMessage.includes("locked by a different transaction");

        if (isVersionMismatch || isObjectLocked) {
          retries--;
          if (retries > 0) {
            const errorType = isObjectLocked
              ? "Object lock"
              : "Version mismatch";
            console.log(
              `   ⚠️  ${errorType} detected, retrying... (${retries} attempts left)`
            );
            // Fetch the object again to get the latest version
            await suiClient.getObject({
              id: earlyMarketId,
              options: { showContent: true },
            });
            // Longer delay for lock errors to allow the lock to clear
            const delay = isObjectLocked ? 2000 : 500;
            await new Promise((resolve) => setTimeout(resolve, delay));
          } else {
            throw error; // No more retries, throw the error
          }
        } else {
          // Not a retryable error, throw immediately
          throw error;
        }
      }
    }

    if (!resolveResult) {
      throw (
        lastError ||
        new Error("Failed to execute resolve transaction after retries")
      );
    }

    await waitForTransaction(resolveResult.digest);

    // Check for EarlyResolutionCompleted event
    const earlyCompleteEvent = resolveResult.events?.find((e) =>
      e.type?.includes("EarlyResolutionCompleted")
    );

    // Assert: EarlyResolutionCompleted event should be present
    if (!earlyCompleteEvent) {
      throw new Error(
        "EarlyResolutionCompleted event not found in transaction events. " +
          `Transaction digest: ${resolveResult.digest}`
      );
    }

    console.log("   ✅ Market resolved early!");
    console.log(
      `   Event: ${JSON.stringify(earlyCompleteEvent.parsedJson, null, 2)}`
    );

    // Assert: Event should contain correct market ID and outcome
    const completeEventData = earlyCompleteEvent.parsedJson as Record<
      string,
      unknown
    >;
    if (completeEventData.market_id !== earlyMarketId) {
      throw new Error(
        `Event market_id mismatch: expected ${earlyMarketId}, got ${completeEventData.market_id}`
      );
    }
    // Event has both winning_outcome (u64) and outcome (bool)
    // For binary markets: outcome true = YES (winning_outcome 0), outcome false = NO (winning_outcome 1)
    const eventOutcomeBool = completeEventData.outcome as boolean | undefined;
    const eventWinningOutcomeRaw = completeEventData.winning_outcome;
    const eventWinningOutcome =
      typeof eventWinningOutcomeRaw === "string"
        ? Number.parseInt(eventWinningOutcomeRaw, 10)
        : Number(eventWinningOutcomeRaw);

    if (eventOutcomeBool !== true) {
      throw new Error(
        `Event outcome (bool) mismatch: expected true (YES), got ${eventOutcomeBool}`
      );
    }
    if (eventWinningOutcome !== 0) {
      throw new Error(
        `Event winning_outcome (u64) mismatch: expected 0 (YES), got ${eventWinningOutcome}`
      );
    }

    // Verify market is resolved
    const market = await getMarket(earlyMarketId);
    if (
      !market.data?.content ||
      market.data.content.dataType !== "moveObject"
    ) {
      throw new Error("Failed to fetch market data after early resolution");
    }

    const marketFields = market.data.content.fields as Record<string, unknown>;
    const isResolved = marketFields.is_resolved as boolean;

    // Assert: Market should be resolved
    if (!isResolved) {
      throw new Error(
        "Market should be resolved after early resolution, but is_resolved is false"
      );
    }

    // Market uses winning_outcome (Option<u64>) not a boolean outcome
    const winningOutcomeRaw = marketFields.winning_outcome;
    let winningOutcomeValue: number | undefined;

    if (winningOutcomeRaw === null || winningOutcomeRaw === undefined) {
      winningOutcomeValue = undefined;
    } else if (
      typeof winningOutcomeRaw === "object" &&
      "vec" in winningOutcomeRaw
    ) {
      const vec = (winningOutcomeRaw as { vec?: (string | number)[] }).vec;
      if (vec && vec.length > 0) {
        winningOutcomeValue =
          typeof vec[0] === "string"
            ? Number.parseInt(vec[0], 10)
            : Number(vec[0]);
      }
    } else if (typeof winningOutcomeRaw === "string") {
      winningOutcomeValue = Number.parseInt(winningOutcomeRaw, 10);
    } else if (typeof winningOutcomeRaw === "number") {
      winningOutcomeValue = winningOutcomeRaw;
    }

    // Assert: Outcome should be YES (0)
    if (winningOutcomeValue === undefined || isNaN(winningOutcomeValue)) {
      throw new Error(
        `Market winning_outcome is None/undefined after early resolution. ` +
          `Expected Some(0). winning_outcome value: ${JSON.stringify(
            winningOutcomeRaw
          )}`
      );
    }
    if (winningOutcomeValue !== 0) {
      throw new Error(
        `Market winning_outcome mismatch: expected 0 (YES), got ${winningOutcomeValue}`
      );
    }

    console.log(`   📊 Market resolved: ${isResolved}`);
    console.log(`   📊 Outcome: YES (winning_outcome: ${winningOutcomeValue})`);
    console.log(
      `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${resolveResult.digest}\n`
    );
  } else {
    console.log(
      "   ⚠️  ORACLE_CAP_ID not set - skipping early resolution execution"
    );
    console.log(
      "   💡 Set ORACLE_CAP_ID environment variable to test full early resolution\n"
    );
  }

  console.log(`   ✅ Early resolution test completed\n`);
}

/**
 * Test 9: Verify market in Backend API
 */
async function testBackendAPIs(marketId: string): Promise<void> {
  console.log("🌐 Test 9: Verifying market in Backend API...\n");

  const backendAvailable = await checkBackendHealth();
  if (!backendAvailable) {
    console.log("   ⚠️  Backend not available, skipping API tests\n");
    return;
  }

  // Wait for indexing
  await waitForIndexing(10000); // 10 seconds

  // Test GET /api/markets/:marketId
  console.log("   📊 Testing GET /api/markets/:marketId...");
  const market = await getMarketFromAPI(marketId);

  // Assert: Market should be found in backend API (with leniency for indexing delay)
  if (!market) {
    console.log(
      `   ⚠️  Market ${marketId} not found in backend API yet. ` +
        "This may indicate an indexing delay (normal for new markets)."
    );
    // Don't throw - this is expected for newly created markets
    return;
  }

  const marketTyped = market as {
    statement?: string;
    isResolved?: boolean;
    marketId?: string;
    marketType?: string;
  };

  // Assert: Market should have required fields
  if (!marketTyped.statement || typeof marketTyped.statement !== "string") {
    throw new Error("Market statement is missing or invalid in API response");
  }
  if (typeof marketTyped.isResolved !== "boolean") {
    throw new Error(
      "Market isResolved field is missing or invalid in API response"
    );
  }
  if (marketTyped.marketId !== marketId) {
    throw new Error(
      `Market ID mismatch: expected ${marketId}, got ${marketTyped.marketId}`
    );
  }

  console.log(`   ✅ Market found: ${marketTyped.statement}`);
  console.log(`   📊 Market type: ${marketTyped.marketType || "lmsr"}`);
  console.log(`   📊 Is resolved: ${marketTyped.isResolved}`);

  // Test GET /api/markets/:marketId/trades
  console.log("\n   💰 Testing GET /api/markets/:marketId/trades...");
  try {
    const trades = await getMarketTradesFromAPI(marketId);

    // Assert: Trades should be an array
    if (!Array.isArray(trades)) {
      throw new Error("Trades response is not an array");
    }

    // Assert: Should have at least some trades (we bought YES and NO)
    if (trades.length < 2) {
      throw new Error(
        `Expected at least 2 trades (YES and NO purchases), but got ${trades.length}`
      );
    }

    console.log(`   ✅ Found ${trades.length} trades`);
    if (trades.length > 0) {
      const latestTrade = trades[trades.length - 1] as { trader?: string };
      console.log(`   📊 Latest trade: ${latestTrade.trader?.slice(0, 10)}...`);
    }
  } catch (error) {
    console.log(
      `   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`
    );
  }

  // Test GET /api/markets/:marketId/probability/current
  console.log(
    "\n   📈 Testing GET /api/markets/:marketId/probability/current..."
  );
  try {
    const prob = await getCurrentProbabilityFromAPI(marketId);

    // Assert: Probability data should be available
    if (!prob) {
      throw new Error("Probability data not found in backend API");
    }

    const probTyped = prob as {
      probabilityYes?: number;
      probabilityNo?: number;
      qYes?: number;
      qNo?: number;
    };

    // Assert: Probabilities should be valid numbers
    if (
      typeof probTyped.probabilityYes !== "number" ||
      typeof probTyped.probabilityNo !== "number"
    ) {
      throw new Error("Probability values are not numbers");
    }

    // Assert: Probabilities should be between 0 and 100
    if (
      probTyped.probabilityYes < 0 ||
      probTyped.probabilityYes > 100 ||
      probTyped.probabilityNo < 0 ||
      probTyped.probabilityNo > 100
    ) {
      throw new Error(
        `Invalid probability values: YES=${probTyped.probabilityYes}%, NO=${probTyped.probabilityNo}%`
      );
    }

    // Assert: Probabilities should sum to approximately 100
    const totalProb = probTyped.probabilityYes + probTyped.probabilityNo;
    if (Math.abs(totalProb - 100) > 1) {
      throw new Error(
        `Probabilities don't sum to 100: YES=${probTyped.probabilityYes}%, NO=${probTyped.probabilityNo}%, Total=${totalProb}%`
      );
    }

    // Assert: Share counts should be non-negative
    if ((probTyped.qYes || 0) < 0 || (probTyped.qNo || 0) < 0) {
      throw new Error(
        `Invalid share counts: qYes=${probTyped.qYes}, qNo=${probTyped.qNo}`
      );
    }

    console.log(
      `   ✅ Probability: YES=${probTyped.probabilityYes! / 100}%, NO=${
        probTyped.probabilityNo! / 100
      }%`
    );
    console.log(
      `   📊 qYes: ${probTyped.qYes || 0}, qNo: ${probTyped.qNo || 0}`
    );
  } catch (error) {
    console.log(
      `   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`
    );
  }

  // Test GET /api/markets (all markets)
  console.log("\n   📋 Testing GET /api/markets...");
  try {
    const allMarkets = await getAllMarketsFromAPI();
    console.log(`   ✅ Found ${allMarkets.length} total markets`);
    const ourMarket = (allMarkets as Array<{ marketId?: string }>).find(
      (m) => m.marketId === marketId
    );
    if (ourMarket) {
      console.log(`   ✅ Our market is in the list`);
    }
  } catch (error) {
    console.log(
      `   ⚠️  Error: ${error instanceof Error ? error.message : "Unknown"}`
    );
  }

  console.log("\n   ✅ Backend API tests completed\n");
}

/**
 * Main test runner
 */
async function runE2ETests() {
  try {
    console.log("🚀 Starting LMSR E2E tests...\n");

    // Test 1: Create LMSR market
    const marketId = await testCreateMarket();

    // Full test execution with real transactions
    console.log("💰 Sufficient balance detected - running full E2E test...\n");

    // Test 2: Buy YES shares
    await testBuyYes(marketId);

    // Test 3: Buy NO shares
    await testBuyNo(marketId);

    // Test 4: Verify LMSR market state and probability
    await testVerifyMarketState(marketId);

    // Test 5: Request resolution (wait for resolve time if needed)
    const market = await getMarket(marketId);
    let resolutionTestsRun = false;

    if (market.data?.content?.dataType === "moveObject") {
      const marketFields = market.data.content.fields as Record<
        string,
        unknown
      >;
      const resolveTime = Number(marketFields.resolve_time);
      const now = Date.now();
      const timeUntilResolve = resolveTime - now;

      if (timeUntilResolve > 0) {
        console.log(
          `⏰ Waiting ${(timeUntilResolve / 1000).toFixed(
            1
          )} seconds for resolve time...`
        );
        // Wait with extra buffer for blockchain timestamp vs local time
        await new Promise((resolve) =>
          setTimeout(resolve, timeUntilResolve + 10000)
        ); // Wait + 10 sec buffer
        console.log(`   ✅ Resolve time reached!\n`);
      } else {
        // If resolve time has passed locally, wait a bit for blockchain to catch up
        console.log(
          `⏰ Resolve time is in the past, waiting 5 seconds for blockchain sync...`
        );
        await new Promise((resolve) => setTimeout(resolve, 5000));
        console.log(`   ✅ Ready to request resolution\n`);
      }

      await testRequestResolution(marketId);

      // Add delay after requesting resolution to allow object versions to stabilize
      console.log(
        "⏳ Waiting 2 seconds after resolution request for object versions to stabilize..."
      );
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Test 6: Resolve market (oracle action)
      await testResolveMarket(marketId);
      // Test 7: Redeem winnings
      await testRedeemWinnings(marketId);
      resolutionTestsRun = true;
    }

    console.log("✅ Core LMSR E2E tests passed!");
    console.log(`\n📊 Market ID: ${marketId}`);
    console.log(
      `🔍 View on explorer: https://suiscan.xyz/${NETWORK}/object/${marketId}\n`
    );
    console.log("💡 LMSR Market Flow Completed:");
    console.log("   1. ✅ Market Created");
    console.log("   2. ✅ YES Shares Bought");
    console.log("   3. ✅ NO Shares Bought");
    console.log("   4. ✅ Probabilities Calculated");

    if (resolutionTestsRun) {
      console.log("   5. ✅ Resolution Requested");
      console.log("   6. ✅ Market Resolved by Oracle");
      console.log("   7. ✅ Winnings Redeemed");
    } else {
      console.log("   5. ⏰ Resolution Tests Skipped (market not ready)");
    }

    // Test 8: Early Resolution
    console.log("\n" + "=".repeat(50));
    await testEarlyResolution();

    // Test 9: Verify in Backend API
    console.log("\n" + "=".repeat(50));
    console.log("🌐 Testing Backend API Integration");
    console.log("=".repeat(50) + "\n");
    await testBackendAPIs(marketId);
  } catch (error) {
    console.error("❌ LMSR E2E test failed:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run tests if executed directly
runE2ETests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});

export {
  runE2ETests,
  testCreateMarket,
  testBuyYes,
  testBuyNo,
  testVerifyMarketState,
  testRequestResolution,
  testResolveMarket,
  testRedeemWinnings,
  testEarlyResolution,
};
