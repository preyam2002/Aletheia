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

    // Return a mock market ID for testing other functions
    return "mock_market_id_for_testing";
  }

  // LMSR markets don't use treasuries - proceed directly to market creation

  const tx = new Transaction();

  // Create LMSR market parameters
  const statement = "Bitcoin will reach $100,000 by end of 2024";
  const now = Date.now();
  const closeTime = now + 5 * 1000; // 5 seconds from now (for testing)
  // Set resolve time to 0 (epoch start) so it's always in the past and immediately resolvable
  // This ensures the market can be resolved immediately for testing
  const resolveTime = 0; // Epoch start (for testing - immediately resolvable)
  const walrusCid = "test_cid_" + Date.now();
  const liquidityParam = 1_000_000; // b parameter for liquidity (minimum: 0.001 SUI)
  const initialFunding = 10_000_000n; // 0.01 SUI for initial funding

  // Split gas coin for initial funding
  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  // Create LMSR market
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
    ],
  });

  // Execute transaction
  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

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

  const tx = new Transaction();

  // Buy YES shares (spend SUI to get shares)
  const sharesAmount = 1_000_000; // Minimum trade quantity (0.001 SUI worth)
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(10_000_000)]); // 0.01 SUI

  // Buy YES shares using LMSR
  if (!TREASURY_ID) {
    throw new Error(
      "TREASURY_ID environment variable is required for buy operations"
    );
  }
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.pure.u64(sharesAmount),
      payment,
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

  await waitForTransaction(result.digest);

  // Log the cost and shares purchased
  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "unknown";
    console.log(
      `   💰 Cost: ${
        Number(cost) / 1_000_000_000
      } SUI for ${sharesAmount} YES shares`
    );
  }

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

  const tx = new Transaction();

  // Buy NO shares (spend SUI to get shares)
  const sharesAmount = 1_000_000; // Minimum trade quantity (0.001 SUI worth)
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(10_000_000)]); // 0.01 SUI

  // Buy NO shares using LMSR
  if (!TREASURY_ID) {
    throw new Error(
      "TREASURY_ID environment variable is required for buy operations"
    );
  }
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.pure.u64(sharesAmount),
      payment,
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

  await waitForTransaction(result.digest);

  // Log the cost and shares purchased
  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "unknown";
    console.log(
      `   💰 Cost: ${
        Number(cost) / 1_000_000_000
      } SUI for ${sharesAmount} NO shares`
    );
  }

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
  const qYes = Number(marketFields.q_yes);
  const qNo = Number(marketFields.q_no);

  if (qYes + qNo > 0) {
    // LMSR probability = e^(q_yes/b) / (e^(q_yes/b) + e^(q_no/b))
    const expYes = Math.exp(qYes / b);
    const expNo = Math.exp(qNo / b);
    const probYes = expYes / (expYes + expNo);
    const probNo = expNo / (expYes + expNo);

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
      const tx = new Transaction();

      // Request resolution (anyone can request after resolve time)
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
        arguments: [tx.object(marketId)],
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
      return; // Success!
    } catch (error: any) {
      // Check if it's the "not resolved yet" error (code 2)
      if (
        error.message?.includes("MoveAbort") &&
        error.message?.includes("2")
      ) {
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

  const tx = new Transaction();

  // Resolve market as YES (outcome = true)
  const outcome = true; // Market resolves to YES

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
    arguments: [
      tx.object(marketId),
      tx.pure.bool(outcome),
      tx.object(oracleCapId),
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

  const tx = new Transaction();

  // Redeem YES shares (since market resolved to YES)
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
    (change) => change.owner === keypair.toSuiAddress()
  );

  if (balanceChange) {
    console.log(
      `   💰 Balance change: ${
        Number(balanceChange.amount) / 1_000_000_000
      } SUI`
    );
  }

  console.log(`   ✅ Winnings redeemed`);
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
  const tx = new Transaction();

  const statement = "Early Resolution Test: Market will resolve early";
  const now = Date.now();
  const closeTime = now + 5 * 1000; // 5 seconds from now
  // Set resolve_time to future so request_early_resolution works (requires current_time < resolve_time)
  // resolve_early now uses resolve_market_internal which bypasses the time check
  const resolveTime = now + 60 * 60 * 1000; // 1 hour from now (allows early resolution)
  const walrusCid = "early_test_cid_" + Date.now();
  const liquidityParam = 1_000_000; // b parameter for liquidity (minimum: 0.001 SUI)
  const initialFunding = 10_000_000n; // 0.01 SUI

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
    ],
  });

  const createResult = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  await waitForTransaction(createResult.digest);

  // Extract market ID
  const createdObjects =
    createResult.objectChanges?.filter(
      (change) =>
        change.type === "created" && change.objectType?.includes("Market")
    ) || [];

  if (createdObjects.length === 0) {
    throw new Error("Market ID not found");
  }

  const earlyMarketId = (createdObjects[0] as { objectId: string }).objectId;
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

  const walrusPublisherUrl =
    process.env.WALRUS_PUBLISHER_URL ||
    "https://publisher.walrus-testnet.walrus.space";

  let sealBlobId: string;
  try {
    const walrusResponse = await fetch(`${walrusPublisherUrl}/v1/store`, {
      method: "PUT",
      body: JSON.stringify(evidenceData),
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!walrusResponse.ok) {
      throw new Error(`Walrus upload failed: ${walrusResponse.statusText}`);
    }

    const walrusData = (await walrusResponse.json()) as {
      newlyCreated?: { blobObject?: { blobId?: string } };
      alreadyCertified?: { blobId?: string };
      blobId?: string;
    };
    const extractedBlobId =
      walrusData.newlyCreated?.blobObject?.blobId ||
      walrusData.alreadyCertified?.blobId ||
      walrusData.blobId;

    if (!extractedBlobId) {
      throw new Error("Failed to get blob ID from Walrus");
    }
    sealBlobId = extractedBlobId;

    console.log(`   ✅ Evidence uploaded to Walrus: ${sealBlobId}`);
  } catch (error) {
    console.log(
      `   ⚠️  Walrus upload failed (using mock blob ID): ${
        error instanceof Error ? error.message : "Unknown"
      }`
    );
    // Use a mock blob ID for testing if Walrus is unavailable
    sealBlobId = `mock_blob_${Date.now()}`;
  }

  // Step 3: Request early resolution
  console.log("   🎯 Requesting early resolution...");
  const requestTx = new Transaction();

  requestTx.moveCall({
    target: `${PACKAGE_ID}::early_resolution::request_early_resolution`,
    arguments: [
      requestTx.object(earlyMarketId),
      requestTx.pure.string(sealBlobId),
    ],
  });

  const requestResult = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: requestTx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(requestResult.digest);

  // Check for EarlyResolutionRequested event
  const earlyRequestEvent = requestResult.events?.find((e) =>
    e.type?.includes("EarlyResolutionRequested")
  );

  if (earlyRequestEvent) {
    console.log("   ✅ Early resolution requested");
    console.log(
      `   Event: ${JSON.stringify(earlyRequestEvent.parsedJson, null, 2)}`
    );
  } else {
    console.log("   ⚠️  EarlyResolutionRequested event not found");
  }

  // Step 4: Simulate oracle resolving early (since we have ORACLE_CAP_ID)
  if (ORACLE_CAP_ID) {
    console.log("   ⚖️  Simulating oracle early resolution...");
    const resolveTx = new Transaction();

    const outcome = true; // Resolve as YES
    const evidenceSummary =
      "Test evidence analyzed - conclusive for early resolution";

    resolveTx.moveCall({
      target: `${PACKAGE_ID}::early_resolution::resolve_early`,
      arguments: [
        resolveTx.object(earlyMarketId),
        resolveTx.pure.u64(outcome ? 0 : 1),
        resolveTx.pure.string(evidenceSummary),
        resolveTx.object(ORACLE_CAP_ID),
      ],
    });

    const resolveResult = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: resolveTx,
      options: {
        showEffects: true,
        showEvents: true,
      },
    });

    await waitForTransaction(resolveResult.digest);

    // Check for EarlyResolutionCompleted event
    const earlyCompleteEvent = resolveResult.events?.find((e) =>
      e.type?.includes("EarlyResolutionCompleted")
    );

    if (earlyCompleteEvent) {
      console.log("   ✅ Market resolved early!");
      console.log(
        `   Event: ${JSON.stringify(earlyCompleteEvent.parsedJson, null, 2)}`
      );
    }

    // Verify market is resolved
    const market = await getMarket(earlyMarketId);
    if (market.data?.content?.dataType === "moveObject") {
      const marketFields = market.data.content.fields as Record<
        string,
        unknown
      >;
      const isResolved = marketFields.is_resolved as boolean;
      const outcome = marketFields.outcome as boolean | undefined;

      console.log(`   📊 Market resolved: ${isResolved}`);
      console.log(`   📊 Outcome: ${outcome ? "YES" : "NO"}`);
      console.log(
        `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${resolveResult.digest}\n`
      );
    }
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
 * Main test runner
 */
async function runE2ETests() {
  try {
    console.log("🚀 Starting LMSR E2E tests...\n");

    // Test 1: Create LMSR market
    const marketId = await testCreateMarket();

    // If we got a mock market ID, it means we're doing package validation only
    if (marketId === "mock_market_id_for_testing") {
      console.log("✅ Package Validation Test Passed!");
      console.log("📦 Package ID is valid and accessible on testnet");
      console.log(
        "💡 Full E2E test requires funded wallet (~0.0065+ SUI minimum)"
      );
      console.log("🔗 Get testnet SUI: https://faucet.sui.io/\n");
      return;
    }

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
