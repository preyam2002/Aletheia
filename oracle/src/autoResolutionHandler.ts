import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

export class AutoResolutionHandler {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private pollTimeout: NodeJS.Timeout | null = null;
  private processedMarkets: Set<string> = new Set(); // Track markets we've already requested resolution for

  constructor(
    client: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    pollingIntervalMs: number = 30000 // Default 30 seconds
  ) {
    console.log("🔧 [AUTO RESOLUTION] Initializing AutoResolutionHandler...");
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
    console.log(`   Package ID: ${packageId}`);
    console.log(`   Polling Interval: ${pollingIntervalMs}ms`);
    console.log("✅ [AUTO RESOLUTION] AutoResolutionHandler initialized");
  }

  /**
   * Check for markets that need resolution
   */
  private async checkMarketsForResolution() {
    const checkStart = Date.now();
    console.log("\n🔄 [AUTO RESOLUTION] Checking markets for resolution...");
    console.log(`   Timestamp: ${new Date().toISOString()}`);
    
    try {
      // Query MarketCreated events to find all markets
      const eventType = `${this.packageId}::lmsr_simple::MarketCreated`;
      console.log(`   Event type: ${eventType}`);
      
      const queryStart = Date.now();
      const { data: events } = await this.client.queryEvents({
        query: {
          MoveEventType: eventType,
        },
        limit: 50, // Query up to 50 markets at a time
        order: "descending", // Get most recent first
      });
      const queryTime = Date.now() - queryStart;
      console.log(`   ✅ Query completed in ${queryTime}ms`);
      console.log(`   Markets found: ${events.length}`);

      if (events.length === 0) {
        console.log("   ℹ️  No markets found");
        return;
      }

      const currentTime = Date.now();
      let marketsNeedingResolution = 0;
      let marketsAlreadyResolved = 0;
      let marketsAlreadyProcessed = 0;
      let marketsNotReady = 0;

      console.log(`   📋 Processing ${events.length} market(s)...`);
      for (let i = 0; i < events.length; i++) {
        const event = events[i];
        const eventData = event.parsedJson as {
          market_id: string;
          statement: string;
        };
        const marketId = eventData.market_id;
        console.log(`   [${i + 1}/${events.length}] Checking market: ${marketId.substring(0, 16)}...`);

        // Skip if we've already requested resolution for this market
        if (this.processedMarkets.has(marketId)) {
          marketsAlreadyProcessed++;
          console.log(`      ⏭️  Already processed, skipping`);
          continue;
        }

        // Fetch the market object to check its current state
        try {
          const marketFetchStart = Date.now();
          const marketObject = await this.client.getObject({
            id: marketId,
            options: {
              showContent: true,
            },
          });
          const marketFetchTime = Date.now() - marketFetchStart;
          console.log(`      ✅ Market fetched in ${marketFetchTime}ms`);

          if (!marketObject.data || !("content" in marketObject.data)) {
            console.log(`      ⚠️  Market object not found, skipping`);
            continue;
          }

          const content = marketObject.data.content as {
            fields: Record<string, unknown>;
          };
          const fields = content.fields;

          const isResolved = fields.is_resolved as boolean;
          const resolveTime = parseInt(fields.resolve_time as string);
          const timeUntilResolve = resolveTime - currentTime;
          const hoursUntilResolve = timeUntilResolve / (1000 * 60 * 60);

          console.log(`      Is resolved: ${isResolved}`);
          console.log(`      Resolve time: ${new Date(resolveTime).toISOString()}`);
          console.log(`      Time until resolve: ${hoursUntilResolve.toFixed(2)} hours`);

          // Skip if already resolved
          if (isResolved) {
            marketsAlreadyResolved++;
            console.log(`      ⏭️  Already resolved, skipping`);
            continue;
          }

          // Check if resolve_time has passed
          if (currentTime >= resolveTime) {
            console.log(`      ⏰ Resolve time has passed, requesting resolution...`);
            await this.requestResolution(marketId);
            this.processedMarkets.add(marketId);
            marketsNeedingResolution++;
          } else {
            marketsNotReady++;
            console.log(`      ⏳ Not ready yet (${hoursUntilResolve.toFixed(2)} hours remaining)`);
          }
        } catch (error) {
          console.error(`      ❌ Error checking market ${marketId}:`);
          if (error instanceof Error) {
            console.error(`         Error message: ${error.message}`);
          } else {
            console.error(`         Error: ${JSON.stringify(error)}`);
          }
          continue;
        }
      }

      const checkTime = Date.now() - checkStart;
      console.log(`\n✅ [AUTO RESOLUTION] Check completed in ${checkTime}ms`);
      console.log(`   Summary:`);
      console.log(`   - Markets needing resolution: ${marketsNeedingResolution}`);
      console.log(`   - Markets already resolved: ${marketsAlreadyResolved}`);
      console.log(`   - Markets already processed: ${marketsAlreadyProcessed}`);
      console.log(`   - Markets not ready yet: ${marketsNotReady}`);
      
      if (marketsNeedingResolution > 0) {
        console.log(`   ✅ Requested resolution for ${marketsNeedingResolution} market(s)`);
      }
    } catch (error) {
      const checkTime = Date.now() - checkStart;
      console.error("❌ [AUTO RESOLUTION] Error checking markets for resolution:");
      console.error(`   Processing time before error: ${checkTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }

  /**
   * Check if resolution has already been requested for a market
   */
  private async hasResolutionBeenRequested(marketId: string): Promise<boolean> {
    try {
      const eventType = `${this.packageId}::lmsr_simple::ResolutionRequested`;
      const { data: events } = await this.client.queryEvents({
        query: {
          MoveEventType: eventType,
        },
        limit: 100, // Check up to 100 recent events
        order: "descending",
      });

      return events.some(
        (event) =>
          (event.parsedJson as { market_id: string })?.market_id === marketId
      );
    } catch (error) {
      return false; // Assume not requested if we can't check
    }
  }

  /**
   * Call request_resolution on a market
   */
  private async requestResolution(marketId: string) {
    const requestStart = Date.now();
    console.log(`   📝 [AUTO RESOLUTION] Requesting resolution for market: ${marketId}`);
    
    try {
      // Double-check market state before attempting transaction
      console.log(`      📥 Fetching market state...`);
      const marketFetchStart = Date.now();
      const marketObject = await this.client.getObject({
        id: marketId,
        options: {
          showContent: true,
        },
      });
      const marketFetchTime = Date.now() - marketFetchStart;
      console.log(`      ✅ Market fetched in ${marketFetchTime}ms`);

      if (!marketObject.data || !("content" in marketObject.data)) {
        console.log(`      ⚠️  Market object not found, marking as processed`);
        this.processedMarkets.add(marketId); // Mark as processed to avoid retrying
        return;
      }

      const content = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = content.fields;
      const isResolved = fields.is_resolved as boolean;

      // Check if market is already resolved
      if (isResolved) {
        console.log(`      ⏭️  Market already resolved, marking as processed`);
        this.processedMarkets.add(marketId); // Mark as processed
        return;
      }

      // Check if resolution has already been requested
      console.log(`      🔍 Checking if resolution already requested...`);
      const checkStart = Date.now();
      const alreadyRequested = await this.hasResolutionBeenRequested(marketId);
      const checkTime = Date.now() - checkStart;
      console.log(`      ✅ Check completed in ${checkTime}ms`);
      
      if (alreadyRequested) {
        console.log(`      ⏭️  Resolution already requested, marking as processed`);
        this.processedMarkets.add(marketId); // Mark as processed
        return;
      }

      // Retry logic to handle blockchain timestamp lag
      // The blockchain's epoch_timestamp_ms() can lag behind local time
      let retries = 0;
      const maxRetries = 12; // Try for up to 1 minute (12 * 5 seconds)
      const retryDelay = 5000; // 5 seconds between retries

      while (retries < maxRetries) {
        console.log(`      📝 Building transaction... (attempt ${retries + 1}/${maxRetries})`);
        const tx = new Transaction();

        tx.moveCall({
          target: `${this.packageId}::lmsr_simple::request_resolution`,
          arguments: [tx.object(marketId)],
        });

        try {
          console.log(`      📤 Signing and executing transaction...`);
          const txStart = Date.now();
          const result = await this.client.signAndExecuteTransaction({
            signer: this.keypair,
            transaction: tx,
          });
          const txTime = Date.now() - txStart;
          
          const totalTime = Date.now() - requestStart;
          console.log(`      ✅ Transaction executed in ${txTime}ms`);
          console.log(`      Transaction digest: ${result.digest}`);
          console.log(`      Effects status: ${result.effects?.status?.status || "unknown"}`);
          console.log(`   ✅ [AUTO RESOLUTION] Resolution requested successfully`);
          console.log(`      Total processing time: ${totalTime}ms`);
          return; // Success!
        } catch (txError) {
          // Check if it's the "not resolved yet" error (code 2)
          if (
            txError instanceof Error &&
            txError.message?.includes("MoveAbort") &&
            txError.message?.includes("2")
          ) {
            retries++;
            if (retries < maxRetries) {
              console.log(
                `      ⏳ Blockchain timestamp not ready yet, waiting ${retryDelay / 1000} seconds... (attempt ${retries}/${maxRetries})`
              );
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              continue;
            } else {
              // Max retries reached, throw the error
              throw txError;
            }
          }
          // If it's a different error, throw it immediately
          throw txError;
        }
      }
    } catch (error) {
      const totalTime = Date.now() - requestStart;
      console.error(`   ❌ [AUTO RESOLUTION] Error requesting resolution for market ${marketId}:`);
      console.error(`      Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`      Error message: ${error.message}`);
        console.error(`      Error stack: ${error.stack}`);
        
        // Check if it's the "not resolved yet" error (abort code 2) - timestamp sync issue
        if (
          error.message.includes("MoveAbort") &&
          error.message.includes("2")
        ) {
          console.log(`      ⏳ Market resolve_time not reached on blockchain yet (timestamp sync issue)`);
          console.log(`      🔄 Removing from processed set to allow retry on next poll`);
          this.processedMarkets.delete(marketId); // Remove so it can be retried
          return; // Don't throw, allow next poll to retry
        }
        
        // Check if it's the "already resolved" error (abort code 3)
        if (
          error.message.includes("MoveAbort") &&
          (error.message.includes("3") || error.message.includes("EMarketAlreadyResolved"))
        ) {
          console.log(`      ℹ️  Market already resolved (expected), marking as processed`);
          this.processedMarkets.add(marketId); // Mark as processed to avoid retrying
          return;
        }
      } else {
        console.error(`      Error: ${JSON.stringify(error)}`);
      }
      // Remove from processed set so we can retry later (unless it's already resolved)
      console.log(`      🔄 Removing from processed set to allow retry`);
      this.processedMarkets.delete(marketId);
    }
  }

  /**
   * Run the polling job
   */
  private async runPollingJob(): Promise<void> {
    if (!this.isRunning) {
      console.log("⏸️  [AUTO RESOLUTION] Handler not running, skipping poll cycle");
      return;
    }

    try {
      await this.checkMarketsForResolution();
    } catch (error) {
      console.error("❌ [AUTO RESOLUTION] Error in auto-resolution polling job:");
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }

    // Schedule next poll
    console.log(`   ⏰ Scheduling next poll in ${this.pollingIntervalMs}ms`);
    this.pollTimeout = global.setTimeout(() => {
      this.runPollingJob();
    }, this.pollingIntervalMs);
  }

  /**
   * Start the auto-resolution handler
   */
  async start() {
    console.log("\n🚀 [AUTO RESOLUTION] Starting AutoResolutionHandler...");
    
    if (this.isRunning) {
      console.log("⚠️  [AUTO RESOLUTION] Auto-resolution handler already running");
      return;
    }

    console.log("🤖 [AUTO RESOLUTION] Starting auto-resolution handler...");
    console.log(`   Polling interval: ${this.pollingIntervalMs}ms`);
    console.log(`   Package ID: ${this.packageId}`);
    console.log(`   Processed markets count: ${this.processedMarkets.size}`);

    this.isRunning = true;
    console.log("   ✅ Handler marked as running");

    // Start the polling loop
    console.log("   🔄 Starting first poll cycle...");
    this.runPollingJob();

    console.log("✅ [AUTO RESOLUTION] Auto-resolution handler started successfully");
  }

  /**
   * Stop the auto-resolution handler
   */
  async stop() {
    console.log("\n🛑 [AUTO RESOLUTION] Stopping AutoResolutionHandler...");
    
    if (!this.isRunning) {
      console.log("⚠️  [AUTO RESOLUTION] Handler was not running");
      return;
    }

    console.log("   Marking handler as stopped...");
    this.isRunning = false;

    if (this.pollTimeout) {
      console.log("   Clearing poll timeout...");
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
      console.log("   ✅ Poll timeout cleared");
    } else {
      console.log("   ℹ️  No active poll timeout to clear");
    }

    console.log(`   Processed markets count: ${this.processedMarkets.size}`);
    console.log("✅ [AUTO RESOLUTION] Auto-resolution handler stopped successfully");
  }
}
