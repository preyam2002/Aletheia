/**
 * E2E Test for Blockchain Timestamp Lag Issue
 *
 * This test verifies that the system correctly handles blockchain timestamp lag
 * when requesting market resolution. The blockchain's epoch_timestamp_ms() can
 * lag significantly behind real-world time, causing request_resolution to fail
 * even when local time indicates resolve_time has passed.
 *
 * Test Flow:
 * 1. Create a market with resolve_time in the near future (30 seconds)
 * 2. Wait for resolve_time to pass (according to local time)
 * 3. Attempt to request resolution with retry logic
 * 4. Verify blockchain timestamp lag and retry behavior
 * 5. Confirm resolution request succeeds after blockchain catches up
 *
 * Requirements:
 * - SUI_TEST_PRIVATE_KEY environment variable
 * - PACKAGE_ID environment variable
 * - Sui testnet/devnet RPC access
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import { uploadToWalrus } from "./utils/walrus-helper";
import { setGasPayment } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error(
    "SUI_TEST_PRIVATE_KEY environment variable is required (hex format)"
  );
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(
  process.env.SUI_TEST_PRIVATE_KEY!
);

/**
 * Get blockchain timestamp from latest checkpoint
 */
async function getBlockchainTimestamp(): Promise<number | null> {
  try {
    const latestCheckpoint = await suiClient.getLatestCheckpointSequenceNumber();
    const checkpoint = await suiClient.getCheckpoint({
      id: latestCheckpoint,
    });
    const timestamp =
      (checkpoint as any).timestampMs ||
      (checkpoint as any).timestamp_ms ||
      (checkpoint as any).timestamp;
    return timestamp ? Number(timestamp) : null;
  } catch (error) {
    console.log(
      `   ⚠️  Could not fetch blockchain timestamp: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return null;
  }
}

/**
 * Get market resolve_time from on-chain state
 */
async function getMarketResolveTime(
  marketId: string
): Promise<number | null> {
  try {
    const marketObject = await suiClient.getObject({
      id: marketId,
      options: { showContent: true },
    });

    if (marketObject.data && "content" in marketObject.data) {
      const content = marketObject.data.content as {
        fields?: Record<string, unknown>;
      };
      if (content.fields?.resolve_time) {
        return Number(content.fields.resolve_time);
      }
    }
    return null;
  } catch (error) {
    console.log(
      `   ⚠️  Could not fetch market resolve_time: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return null;
  }
}

/**
 * Create a market with resolve_time in the near future
 */
async function createMarketWithNearResolveTime(
  resolveTimeOffsetMs: number = 30000
): Promise<string> {
  console.log("📝 Creating market with near resolve_time...");

  const statement = `Timestamp Lag Test: ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 10 * 60 * 1000; // 10 minutes from now
  const resolveTime = now + resolveTimeOffsetMs; // Near future (default 30 seconds)

  console.log(`   Statement: "${statement}"`);
  console.log(
    `   Close time: ${new Date(closeTime).toISOString()} (${Math.floor((closeTime - now) / 1000)}s from now)`
  );
  console.log(
    `   Resolve time: ${new Date(resolveTime).toISOString()} (${Math.floor((resolveTime - now) / 1000)}s from now)`
  );

  // Upload evidence to Walrus
  const evidenceData = JSON.stringify({
    statement,
    category: "test",
    evidence: "E2E test for timestamp lag",
    creator: keypair.toSuiAddress(),
    timestamp: now,
    marketType: "LMSR",
  });

  const walrusResult = await uploadToWalrus(evidenceData);
  const walrusCid = walrusResult.cid;

  console.log(`   📦 Evidence uploaded to Walrus: ${walrusCid}`);

  // Create market
  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const liquidityParam = 1_000_000; // 0.001 SUI
  const initialFunding = 10_000_000n; // 0.01 SUI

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
    },
  });

  // Extract market ID from events
  const marketCreatedEvent = result.events?.find((e) =>
    e.type?.includes("MarketCreated")
  );

  if (!marketCreatedEvent) {
    throw new Error("MarketCreated event not found");
  }

  const eventData = marketCreatedEvent.parsedJson as { market_id: string };
  const marketId = eventData.market_id;

  console.log(`   ✅ Market created: ${marketId}`);
  console.log(
    `   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`
  );

  return marketId;
}

/**
 * Request resolution with comprehensive retry logic and diagnostics
 */
async function requestResolutionWithRetries(
  marketId: string,
  maxRetries: number = 60,
  retryDelay: number = 5000
): Promise<void> {
  console.log("🎯 Requesting market resolution with retry logic...");
  console.log(`   Max retries: ${maxRetries} (${Math.floor((maxRetries * retryDelay) / 1000)}s total)`);
  console.log(`   Retry delay: ${retryDelay / 1000}s\n`);

  // Get initial state
  const resolveTime = await getMarketResolveTime(marketId);
  const blockchainTimestamp = await getBlockchainTimestamp();
  const localTime = Date.now();

  if (resolveTime) {
    console.log(`   📊 On-chain resolve_time: ${new Date(resolveTime).toISOString()}`);
  }
  console.log(`   ⏰ Local time: ${new Date(localTime).toISOString()}`);
  if (blockchainTimestamp) {
    const lag = localTime - blockchainTimestamp;
    console.log(`   🔗 Blockchain timestamp: ${new Date(blockchainTimestamp).toISOString()}`);
    console.log(`   ⚠️  Blockchain lag: ${Math.floor(lag / 1000)}s behind local time`);
    if (resolveTime) {
      const timeUntilResolveOnChain = resolveTime - blockchainTimestamp;
      console.log(
        `   ⏳ Time until resolve (blockchain time): ${
          timeUntilResolveOnChain > 0
            ? `${Math.ceil(timeUntilResolveOnChain / 1000)}s`
            : `${Math.floor(timeUntilResolveOnChain / 1000)}s ago`
        }`
      );
    }
  }
  console.log();

  let retries = 0;
  let lastError: Error | null = null;

  while (retries < maxRetries) {
    // Check blockchain timestamp before attempting
    const currentBlockchainTimestamp = await getBlockchainTimestamp();
    
    if (resolveTime !== null && currentBlockchainTimestamp !== null) {
      const timeUntilResolveOnChain = resolveTime - currentBlockchainTimestamp;
      
      // If blockchain timestamp hasn't reached resolve_time yet, wait
      if (timeUntilResolveOnChain > 0) {
        const waitTime = Math.min(timeUntilResolveOnChain + 1000, retryDelay); // Wait until ready, but max retryDelay
        console.log(
          `   ⏳ Blockchain timestamp not ready yet. ` +
          `Resolve time: ${new Date(resolveTime).toISOString()}, ` +
          `Blockchain time: ${new Date(currentBlockchainTimestamp).toISOString()}, ` +
          `Waiting ${Math.ceil(waitTime / 1000)}s... (attempt ${retries + 1}/${maxRetries})`
        );
        await new Promise((resolve) => setTimeout(resolve, waitTime));
        retries++;
        continue;
      }
    }

    try {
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

      console.log(`   📤 Attempt ${retries + 1}/${maxRetries}: Requesting resolution...`);

      const result = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showEvents: true,
        },
      });

      // Verify ResolutionRequested event
      const resolutionEvent = result.events?.find((e) =>
        e.type?.includes("ResolutionRequested")
      );

      if (!resolutionEvent) {
        throw new Error("ResolutionRequested event not found");
      }

      const eventData = resolutionEvent.parsedJson as { market_id: string };
      if (eventData.market_id !== marketId) {
        throw new Error(
          `Event market_id mismatch: expected ${marketId}, got ${eventData.market_id}`
        );
      }

      console.log(`   ✅ SUCCESS! Resolution requested on attempt ${retries + 1}`);
      console.log(`   Transaction: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`);

      // Log final state
      const finalBlockchainTimestamp = await getBlockchainTimestamp();
      const finalLocalTime = Date.now();
      if (finalBlockchainTimestamp) {
        const finalLag = finalLocalTime - finalBlockchainTimestamp;
        console.log(`   📊 Final state:`);
        console.log(`      Local time: ${new Date(finalLocalTime).toISOString()}`);
        console.log(`      Blockchain time: ${new Date(finalBlockchainTimestamp).toISOString()}`);
        console.log(`      Blockchain lag: ${Math.floor(finalLag / 1000)}s`);
      }

      return; // Success!
    } catch (error: unknown) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const errorMessage = lastError.message;

      // Check if it's the "not resolved yet" error (code 2)
      if (errorMessage.includes("MoveAbort") && errorMessage.includes("2")) {
        retries++;
        if (retries < maxRetries) {
          // Update diagnostics
          const currentBlockchainTimestamp = await getBlockchainTimestamp();
          const currentLocalTime = Date.now();

          console.log(`   ❌ Failed: Market not yet resolvable by chain (MoveAbort 2)`);
          if (resolveTime) {
            const timeUntilResolve = resolveTime - currentLocalTime;
            console.log(
              `      Time difference (local): ${
                timeUntilResolve > 0
                  ? `${Math.ceil(timeUntilResolve / 1000)}s remaining`
                  : `${Math.floor(Math.abs(timeUntilResolve) / 1000)}s past`
              }`
            );
          }
          if (currentBlockchainTimestamp) {
            const lag = currentLocalTime - currentBlockchainTimestamp;
            console.log(
              `      Blockchain lag: ${Math.floor(lag / 1000)}s behind local time`
            );
            if (resolveTime) {
              const timeUntilResolveOnChain = resolveTime - currentBlockchainTimestamp;
              console.log(
                `      Time until resolve (blockchain): ${
                  timeUntilResolveOnChain > 0
                    ? `${Math.ceil(timeUntilResolveOnChain / 1000)}s`
                    : `${Math.floor(timeUntilResolveOnChain / 1000)}s ago`
                }`
              );
            }
          }
          console.log(
            `   ⏳ Waiting ${retryDelay / 1000}s before retry ${retries}/${maxRetries}...\n`
          );
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
          continue;
        }
      }

      // For other errors or max retries reached, throw
      throw lastError;
    }
  }

  // Max retries exceeded
  const finalBlockchainTimestamp = await getBlockchainTimestamp();
  const finalLocalTime = Date.now();

  console.error(`   ❌ FAILED: Max retries (${maxRetries}) exceeded`);
  if (resolveTime) {
    const timeUntilResolve = resolveTime - finalLocalTime;
    console.error(
      `      Time difference (local): ${
        timeUntilResolve > 0
          ? `${Math.ceil(timeUntilResolve / 1000)}s remaining`
          : `${Math.floor(Math.abs(timeUntilResolve) / 1000)}s past`
      }`
    );
  }
  if (finalBlockchainTimestamp) {
    const lag = finalLocalTime - finalBlockchainTimestamp;
    console.error(
      `      Blockchain lag: ${Math.floor(lag / 1000)}s behind local time`
    );
    if (resolveTime) {
      const timeUntilResolveOnChain = resolveTime - finalBlockchainTimestamp;
      console.error(
        `      Time until resolve (blockchain): ${
          timeUntilResolveOnChain > 0
            ? `${Math.ceil(timeUntilResolveOnChain / 1000)}s`
            : `${Math.floor(timeUntilResolveOnChain / 1000)}s ago`
        }`
      );
    }
  }

  throw new Error(
    `Failed to request resolution after ${maxRetries} retries. ` +
      `Blockchain timestamp may be lagging significantly behind local time.`
  );
}

/**
 * Main test function
 */
async function runTimestampLagTest() {
  console.log("=".repeat(80));
  console.log("🧪 E2E Test: Blockchain Timestamp Lag Handling");
  console.log("=".repeat(80));
  console.log(`Network: ${NETWORK}`);
  console.log(`Package ID: ${PACKAGE_ID}\n`);

  try {
    // Step 1: Create market with resolve_time 30 seconds in the future
    const marketId = await createMarketWithNearResolveTime(30000);

    // Step 2: Wait for resolve_time to pass (according to local time)
    console.log("⏳ Waiting for resolve_time to pass (local time)...");
    const resolveTime = await getMarketResolveTime(marketId);
    if (resolveTime) {
      const waitTime = Math.max(0, resolveTime - Date.now() + 5000); // Add 5s buffer
      if (waitTime > 0) {
        console.log(
          `   Waiting ${Math.ceil(waitTime / 1000)}s for resolve_time to pass...\n`
        );
        await new Promise((resolve) => setTimeout(resolve, waitTime));
      }
    }

    // Step 3: Request resolution with retry logic
    await requestResolutionWithRetries(marketId, 60, 5000);

    console.log("=".repeat(80));
    console.log("✅ Test PASSED: Timestamp lag handled correctly");
    console.log("=".repeat(80));
  } catch (error) {
    console.error("\n" + "=".repeat(80));
    console.error("❌ Test FAILED");
    console.error("=".repeat(80));
    console.error(error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error("\nStack trace:");
      console.error(error.stack);
    }
    process.exit(1);
  }
}

// Run the test
runTimestampLagTest();

