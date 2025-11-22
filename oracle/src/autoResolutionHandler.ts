import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import Market from "./models/Market";

export class AutoResolutionHandler {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private pollingIntervalMs: number;
  private timestampBufferMs: number; // Buffer to account for blockchain timestamp lag
  private isRunning: boolean = false;
  private pollTimeout: NodeJS.Timeout | null = null;
  private pollCount: number = 0;

  constructor(
    client: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    pollingIntervalMs: number = 30000, // Default 30 seconds
    timestampBufferMs: number = 60000 // Default 60 seconds buffer for blockchain timestamp lag
  ) {
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
    this.timestampBufferMs = timestampBufferMs;
    console.log(`🔧 AutoResolutionHandler initialized - polling every ${pollingIntervalMs}ms`);
    console.log(`   📊 Timestamp buffer: ${timestampBufferMs}ms (accounts for blockchain lag)`);
  }

  /**
   * Query MongoDB for markets that need resolution
   * Replaces SuiClient event querying to avoid 50-market limit
   * Uses a timestamp buffer to account for blockchain timestamp lag
   */
  private async checkMarketsForResolution() {
    try {
      // Check MongoDB connection before querying
      const mongoose = await import("mongoose");
      if (mongoose.default.connection.readyState !== 1) {
        console.error("❌ MongoDB not connected. ReadyState:", mongoose.default.connection.readyState);
        console.error("   Connection states: 0=disconnected, 1=connected, 2=connecting, 3=disconnecting");
        return;
      }

      const currentTime = Date.now();
      const currentDate = new Date(currentTime).toISOString();
      // Apply buffer to account for blockchain timestamp lag
      // Only query markets that have been past resolve_time for at least buffer duration
      const queryTime = currentTime - this.timestampBufferMs;
      const queryDate = new Date(queryTime).toISOString();

      console.log(`\n📋 [Poll #${++this.pollCount}] Checking for markets to auto-resolve at ${currentDate}`);
      console.log(`   ⏰ Query time (with ${this.timestampBufferMs}ms buffer): ${queryDate}`);

      console.log(`   📊 Querying markets where: isResolved=false AND resolveTime <= ${queryTime} AND resolutionRequestedAt is null`);

      // Use Mongoose model to find markets
      // Only query markets that have been past resolve_time for at least buffer duration
      // This accounts for potential lag between local time and blockchain epoch_timestamp_ms()
      // Also exclude markets that already have a resolution requested (resolutionRequestedAt is set)
      // This prevents racing with the regular resolution flow
      const unreadyMarkets = await Market.find({
        isResolved: false,
        resolveTime: { $lte: queryTime },
        $or: [
          { resolutionRequestedAt: { $exists: false } },
          { resolutionRequestedAt: null }
        ]
      });

      console.log(`   📌 Query returned ${unreadyMarkets.length} market(s) needing resolution`);

      if (unreadyMarkets.length === 0) {
        console.log(`   ✓ No markets ready for auto-resolution`);
        return;
      }

      // Log details of each market
      for (const market of unreadyMarkets) {
        const marketId = market.marketId;
        const statement = market.statement;
        const resolveTime = market.resolveTime;
        const resolveDate = new Date(resolveTime).toISOString();
        const timePassed = currentTime - resolveTime;
        const secondsPassed = Math.floor(timePassed / 1000);

        console.log(`   📦 Market: ${marketId.slice(0, 8)}...`);
        console.log(`      Statement: "${statement}"`);
        console.log(`      Resolve time: ${resolveDate} (${secondsPassed}s ago)`);
      }

      console.log(`   🚀 Attempting resolution for ${unreadyMarkets.length} market(s)...`);

      for (const market of unreadyMarkets) {
        const marketId = market.marketId;
        await this.requestResolution(marketId);
      }
    } catch (error) {
      console.error(
        "❌ Error checking markets for resolution:",
        error instanceof Error ? error.message : error
      );
      if (error instanceof Error) {
        console.error("[STACK]", error.stack);
      }
    }
  }

  /**
   * Call request_resolution on a market
   * Relies on chain state to handle duplicate requests
   */
  private async requestResolution(marketId: string) {
    try {
      console.log(`\n      → Requesting resolution for market ${marketId.slice(0, 8)}...`);

      // Fetch on-chain market state to verify resolve_time
      let onChainResolveTime: number | null = null;
      let blockchainTimestamp: number | null = null;
      try {
        const marketObject = await this.client.getObject({
          id: marketId,
          options: { showContent: true },
        });

        if (marketObject.data && "content" in marketObject.data) {
          const content = marketObject.data.content as { fields?: Record<string, unknown> };
          if (content.fields?.resolve_time) {
            onChainResolveTime = Number(content.fields.resolve_time);
            const localTime = Date.now();
            const timeUntilResolve = onChainResolveTime - localTime;
            console.log(`      📊 On-chain resolve_time: ${new Date(onChainResolveTime).toISOString()}`);
            console.log(`      ⏰ Local time: ${new Date(localTime).toISOString()}`);
            console.log(`      ⏳ Time until resolve: ${timeUntilResolve > 0 ? `${Math.ceil(timeUntilResolve / 1000)}s` : `${Math.floor(timeUntilResolve / 1000)}s ago`}`);
          }
        }

        // Try to get blockchain timestamp from latest checkpoint
        // This helps diagnose timestamp lag issues
        try {
          const latestCheckpoint = await this.client.getLatestCheckpointSequenceNumber();
          const checkpoint = await this.client.getCheckpoint({
            id: latestCheckpoint,
          });
          // Checkpoint timestamp may be in different formats depending on SDK version
          const timestamp = (checkpoint as any).timestampMs || (checkpoint as any).timestamp_ms || (checkpoint as any).timestamp;
          if (timestamp) {
            blockchainTimestamp = Number(timestamp);
            const localTime = Date.now();
            const lag = localTime - blockchainTimestamp;
            console.log(`      🔗 Blockchain timestamp: ${new Date(blockchainTimestamp).toISOString()}`);
            console.log(`      ⚠️  Blockchain lag: ${Math.floor(lag / 1000)}s behind local time`);
            if (onChainResolveTime !== null) {
              const timeUntilResolveOnChain = onChainResolveTime - blockchainTimestamp;
              console.log(`      ⏳ Time until resolve (blockchain time): ${timeUntilResolveOnChain > 0 ? `${Math.ceil(timeUntilResolveOnChain / 1000)}s` : `${Math.floor(timeUntilResolveOnChain / 1000)}s ago`}`);
            }
          }
        } catch (checkpointError) {
          // Ignore checkpoint errors, not critical - retries will still work
          console.log(`      ⚠️  Could not fetch blockchain timestamp: ${checkpointError instanceof Error ? checkpointError.message : String(checkpointError)}`);
        }
      } catch (error) {
        console.log(`      ⚠️  Could not fetch on-chain market state: ${error instanceof Error ? error.message : String(error)}`);
      }

      // Retry logic to handle blockchain timestamp lag
      // The blockchain's epoch_timestamp_ms() can lag behind local time significantly
      // We check the blockchain timestamp before each attempt to avoid unnecessary failures
      let retries = 0;
      const maxRetries = 60; // Try for up to 5 minutes (60 * 5 seconds) to handle significant lag
      const retryDelay = 5000; // 5 seconds between retries

      // Helper function to get current blockchain timestamp
      const getCurrentBlockchainTimestamp = async (): Promise<number | null> => {
        try {
          const latestCheckpoint = await this.client.getLatestCheckpointSequenceNumber();
          const checkpoint = await this.client.getCheckpoint({
            id: latestCheckpoint,
          });
          const timestamp = (checkpoint as any).timestampMs || (checkpoint as any).timestamp_ms || (checkpoint as any).timestamp;
          return timestamp ? Number(timestamp) : null;
        } catch {
          return null;
        }
      };

      while (retries < maxRetries) {
        // Check blockchain timestamp before attempting
        const currentBlockchainTimestamp = await getCurrentBlockchainTimestamp();
        
        if (onChainResolveTime !== null && currentBlockchainTimestamp !== null) {
          const timeUntilResolveOnChain = onChainResolveTime - currentBlockchainTimestamp;
          
          // If blockchain timestamp hasn't reached resolve_time yet, wait
          if (timeUntilResolveOnChain > 0) {
            const waitTime = Math.min(timeUntilResolveOnChain + 1000, retryDelay); // Wait until ready, but max retryDelay
            console.log(
              `      ⏳ Blockchain timestamp not ready yet. ` +
              `Resolve time: ${new Date(onChainResolveTime).toISOString()}, ` +
              `Blockchain time: ${new Date(currentBlockchainTimestamp).toISOString()}, ` +
              `Waiting ${Math.ceil(waitTime / 1000)}s... (attempt ${retries + 1}/${maxRetries})`
            );
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            retries++;
            continue;
          }
        }

        // Refresh market object to get latest version before attempting
        // This ensures we're using the most up-to-date market state
        try {
          await this.client.getObject({
            id: marketId,
            options: { showContent: true },
          });
        } catch (error) {
          console.log(`      ⚠️  Could not refresh market object: ${error instanceof Error ? error.message : String(error)}`);
        }

        const tx = new Transaction();
        
        // Set gas budget to prevent "could not automatically determine a budget" errors
        // This is especially important when the transaction might fail during dry-run
        tx.setGasBudget(50_000_000); // 0.05 SUI - sufficient for a simple function call

        // Clock object ID is 0x6 (well-known shared object in Sui)
        const CLOCK_OBJECT_ID = "0x6";

        tx.moveCall({
          target: `${this.packageId}::lmsr_market::request_resolution`,
          arguments: [
            tx.object(marketId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
          ],
        });

        console.log(`      📤 Attempt ${retries + 1}: Sending tx to ${this.packageId}::lmsr_market::request_resolution`);

        try {
          const startTime = Date.now();
          const result = await this.client.signAndExecuteTransaction({
            signer: this.keypair,
            transaction: tx,
          });
          const duration = Date.now() - startTime;

          console.log(`      ✅ SUCCESS! Market ${marketId.slice(0, 8)}... resolved`);
          console.log(`         Digest: ${result.digest}`);
          console.log(`         Time: ${duration}ms`);

          // Update MongoDB to mark resolution as requested
          // This prevents duplicate requests in the next poll cycle
          try {
            await Market.updateOne(
              { marketId },
              { $set: { resolutionRequestedAt: Date.now() } }
            );
            console.log(`         📝 Updated MongoDB: resolutionRequestedAt set`);
          } catch (dbError) {
            // Non-critical error, just log it
            console.log(`         ⚠️  Failed to update MongoDB: ${dbError instanceof Error ? dbError.message : String(dbError)}`);
          }

          return; // Success!
        } catch (txError) {
          const errorMsg = txError instanceof Error ? txError.message : String(txError);
          console.log(`      ❌ Tx failed: ${errorMsg.split('\n')[0]}`);

          // Check if it's the "not resolved yet" error (code 2) - timestamp sync issue
          if (errorMsg.includes("MoveAbort") && errorMsg.includes("2")) {
            retries++;
            if (retries < maxRetries) {
              // Log diagnostic info on first retry
              if (retries === 1) {
                const localTime = Date.now();
                console.log(
                  `      ⏳ Market not yet resolvable by chain (MoveAbort 2)`
                );
                if (onChainResolveTime !== null) {
                  const timeUntilResolve = onChainResolveTime - localTime;
                  console.log(
                    `         On-chain resolve_time: ${new Date(onChainResolveTime).toISOString()}`
                  );
                  console.log(
                    `         Local time: ${new Date(localTime).toISOString()}`
                  );
                  console.log(
                    `         Time difference: ${timeUntilResolve > 0 ? `${Math.ceil(timeUntilResolve / 1000)}s remaining` : `${Math.floor(Math.abs(timeUntilResolve) / 1000)}s past`}`
                  );
                }
                if (currentBlockchainTimestamp !== null) {
                  const lag = localTime - currentBlockchainTimestamp;
                  console.log(
                    `         Blockchain timestamp: ${new Date(currentBlockchainTimestamp).toISOString()}`
                  );
                  console.log(
                    `         Blockchain lag: ${Math.floor(lag / 1000)}s behind local time`
                  );
                  if (onChainResolveTime !== null) {
                    const timeUntilResolveOnChain = onChainResolveTime - currentBlockchainTimestamp;
                    console.log(
                      `         Time until resolve (blockchain time): ${timeUntilResolveOnChain > 0 ? `${Math.ceil(timeUntilResolveOnChain / 1000)}s` : `${Math.floor(timeUntilResolveOnChain / 1000)}s ago`}`
                    );
                  }
                }
                console.log(
                  `         ⚠️  Blockchain timestamp may be lagging behind local time`
                );
                console.log(
                  `         🔄 Will retry up to ${maxRetries} times (${Math.floor(maxRetries * retryDelay / 1000)}s total)`
                );
              }
              console.log(
                `      ⏳ Waiting ${retryDelay}ms before retry ${retries}/${maxRetries}`
              );
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              continue;
            } else {
              console.warn(
                `      ⚠️  Market failed max retries (${maxRetries}) - blockchain timestamp may be lagging significantly`
              );
              const localTime = Date.now();
              const finalBlockchainTimestamp = await getCurrentBlockchainTimestamp();
              if (onChainResolveTime !== null) {
                const timeUntilResolve = onChainResolveTime - localTime;
                console.warn(
                  `         On-chain resolve_time: ${new Date(onChainResolveTime).toISOString()}`
                );
                console.warn(
                  `         Local time: ${new Date(localTime).toISOString()}`
                );
                console.warn(
                  `         Difference: ${timeUntilResolve > 0 ? `${Math.ceil(timeUntilResolve / 1000)}s remaining` : `${Math.floor(Math.abs(timeUntilResolve) / 1000)}s past`}`
                );
              }
              if (finalBlockchainTimestamp !== null) {
                const lag = localTime - finalBlockchainTimestamp;
                console.warn(
                  `         Blockchain timestamp: ${new Date(finalBlockchainTimestamp).toISOString()}`
                );
                console.warn(
                  `         Blockchain lag: ${Math.floor(lag / 1000)}s behind local time`
                );
                if (onChainResolveTime !== null) {
                  const timeUntilResolveOnChain = onChainResolveTime - finalBlockchainTimestamp;
                  console.warn(
                    `         Time until resolve (blockchain time): ${timeUntilResolveOnChain > 0 ? `${Math.ceil(timeUntilResolveOnChain / 1000)}s` : `${Math.floor(timeUntilResolveOnChain / 1000)}s ago`}`
                  );
                }
              }
              console.warn(
                `         💡 Consider increasing TIMESTAMP_BUFFER_MS or maxRetries if this persists`
              );
              return;
            }
          }

          // Check if it's the "already resolved" error (abort code 3)
          if (
            errorMsg.includes("MoveAbort") &&
            (errorMsg.includes("3") || errorMsg.includes("EMarketAlreadyResolved"))
          ) {
            console.log(`      ℹ️  Market already resolved (MoveAbort 3), skipping`);

            // Update MongoDB to mark market as resolved
            // This prevents checking it again in future polls
            try {
              await Market.updateOne(
                { marketId },
                { $set: { isResolved: true } }
              );
              console.log(`         📝 Updated MongoDB: isResolved = true`);
            } catch (dbError) {
              console.log(`         ⚠️  Failed to update MongoDB: ${dbError instanceof Error ? dbError.message : String(dbError)}`);
            }

            return;
          }

          // For any other error, log and give up
          console.log(`      ⚠️  Unexpected error, aborting retries: ${errorMsg.slice(0, 100)}`);
          throw txError;
        }
      }
    } catch (error) {
      console.error(
        `      ❌ Error requesting resolution for market ${marketId.slice(0, 8)}...`,
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Run the polling job
   */
  private async runPollingJob(): Promise<void> {
    if (!this.isRunning) {
      console.log("🛑 Auto-resolution handler is not running, exiting polling job");
      return;
    }

    try {
      const startTime = Date.now();
      await this.checkMarketsForResolution();
      const duration = Date.now() - startTime;
      console.log(`   ✓ Poll completed in ${duration}ms\n`);
    } catch (error) {
      console.error(
        "❌ Error in auto-resolution polling job:",
        error instanceof Error ? error.message : error
      );
    }

    // Schedule next poll
    console.log(`   ⏰ Next poll scheduled in ${this.pollingIntervalMs}ms`);
    this.pollTimeout = global.setTimeout(() => {
      this.runPollingJob();
    }, this.pollingIntervalMs);
  }

  /**
   * Start the auto-resolution handler
   */
  async start() {
    console.log(`[DEBUG] start() called, isRunning=${this.isRunning}`);

    if (this.isRunning) {
      console.log("⚠️  Auto-resolution handler already running");
      return;
    }

    try {
      console.log(`\n🚀 Starting AutoResolutionHandler with ${this.pollingIntervalMs}ms polling interval`);
      this.isRunning = true;

      // Wait for MongoDB connection to be ready
      const mongoose = await import("mongoose");
      const maxWaitTime = 30000; // 30 seconds max wait
      const startTime = Date.now();

      while (mongoose.default.connection.readyState !== 1) {
        if (Date.now() - startTime > maxWaitTime) {
          throw new Error(`MongoDB connection timeout after ${maxWaitTime}ms. ReadyState: ${mongoose.default.connection.readyState}`);
        }
        console.log(`   ⏳ Waiting for MongoDB connection... (readyState: ${mongoose.default.connection.readyState})`);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      console.log(`   ✅ MongoDB connection ready (readyState: ${mongoose.default.connection.readyState})`);

      // Add initial delay to let event listeners process any pending resolutions first
      // This prevents racing with the regular resolution flow on startup
      const initialDelay = 5000; // 5 seconds
      console.log(`   ⏳ Waiting ${initialDelay}ms before first poll to avoid racing with event listeners...`);
      await new Promise(resolve => setTimeout(resolve, initialDelay));

      console.log(`[DEBUG] About to call runPollingJob()`);
      this.runPollingJob();
      console.log(`[DEBUG] runPollingJob() has been called`);
    } catch (error) {
      console.error(`[ERROR] Exception in start(): ${error instanceof Error ? error.message : error}`);
      console.error(error);
      throw error;
    }
  }

  /**
   * Stop the auto-resolution handler
   */
  async stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.pollTimeout) {
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
    }
  }
}
