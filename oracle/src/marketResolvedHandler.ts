import { SuiClient, SuiEvent, EventId } from "@mysten/sui/client";
import { AutoDistributionService } from "./autoDistribution";
import cursorDbClient from "./mongodb/cursorDbClient";

interface EventExecutionResult {
  cursor: EventId | null | undefined;
  hasNextPage: boolean;
}

export class MarketResolvedHandler {
  private client: SuiClient;
  private autoDistribution: AutoDistributionService;
  private packageId: string;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private pollTimeout: ReturnType<typeof setTimeout> | null = null;
  private processedMarkets: Set<string> = new Set(); // Track markets we've already processed

  constructor(
    client: SuiClient,
    autoDistribution: AutoDistributionService,
    packageId: string,
    pollingIntervalMs: number = 10000 // Default 10 seconds
  ) {
    console.log("🔧 Initializing MarketResolvedHandler...");
    console.log(`   Package ID: ${packageId}`);
    console.log(`   Polling Interval: ${pollingIntervalMs}ms`);

    this.client = client;
    this.autoDistribution = autoDistribution;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;

    console.log("✅ MarketResolvedHandler initialized");
  }

  /**
   * Handle MarketResolved event - trigger automatic redemption and liquidity reclamation
   */
  private async handleMarketResolved(event: SuiEvent) {
    const startTime = Date.now();
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("✅ [MARKET RESOLVED] Processing market resolution event");
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);
    console.log(`   Timestamp: ${event.timestampMs}`);

    try {
      const eventData = event.parsedJson as {
        market_id: string;
        outcome: boolean;
        final_yes_probability: number;
      };

      const marketId = eventData.market_id;
      console.log(`   Market ID: ${marketId}`);
      console.log(`   Outcome: ${eventData.outcome ? "YES" : "NO"}`);
      console.log(
        `   Final YES Probability: ${eventData.final_yes_probability} basis points`
      );

      // Skip if we've already processed this market
      if (this.processedMarkets.has(marketId)) {
        console.log(`   ⏭️  Market already processed, skipping`);
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        return;
      }

      // Verify market is actually resolved before processing
      const marketObject = await this.client.getObject({
        id: marketId,
        options: {
          showContent: true,
        },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        console.log(`   ⚠️  Market object not found, skipping`);
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        return;
      }

      const content = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = content.fields;
      const isResolved = fields.is_resolved as boolean;

      if (!isResolved) {
        console.log(
          `   ⚠️  Market not yet resolved (event may be stale), skipping`
        );
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        return;
      }

      // Mark as processed immediately to avoid duplicate processing
      this.processedMarkets.add(marketId);

      // Trigger automatic distribution of winnings and liquidity reclamation
      console.log(
        "\n💰 Starting automatic redemption and liquidity reclamation..."
      );
      try {
        await this.autoDistribution.distributeWinnings(marketId);
        console.log(
          `✅ [MARKET RESOLVED] Automatic redemption and reclamation completed for market ${marketId}`
        );
      } catch (distError) {
        console.error("❌ Error during automatic distribution:", distError);
        if (distError instanceof Error) {
          console.error(`   Error message: ${distError.message}`);
          console.error(`   Error stack: ${distError.stack}`);
        }
        // Remove from processed set so we can retry later
        this.processedMarkets.delete(marketId);
        // Don't throw - log the error but don't fail the handler
        // This allows the handler to continue processing other markets
        console.log(
          "   ⚠️  Distribution failed, but market is resolved. Users can manually redeem."
        );
      }

      const totalTime = Date.now() - startTime;
      console.log(`   Total processing time: ${totalTime}ms`);
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    } catch (error) {
      const totalTime = Date.now() - startTime;
      console.error("❌ [ERROR] Error handling market resolved event:");
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    }
  }

  private async executeEventJob(
    eventType: string,
    cursor: EventId | null | undefined
  ): Promise<EventExecutionResult> {
    const jobStart = Date.now();

    try {
      const { data, hasNextPage, nextCursor } = await this.client.queryEvents({
        query: {
          MoveEventType: eventType,
        },
        cursor: cursor || undefined,
        order: "ascending",
        limit: 50, // Process up to 50 events per poll
      });

      if (data.length > 0) {
        console.log(`🔍 [EVENT JOB] Executing event job for: ${eventType}`);
        console.log(`   Events found: ${data.length}`);
        console.log(`   📋 Processing ${data.length} event(s)...`);
        // Process events in sequence
        for (let i = 0; i < data.length; i++) {
          const event = data[i];
          console.log(`   [${i + 1}/${data.length}] Processing event...`);

          if (eventType.includes("MarketResolved")) {
            await this.handleMarketResolved(event);
          } else {
            console.warn(`   ⚠️  Unknown event type, skipping: ${eventType}`);
          }
        }
        console.log(`   ✅ Finished processing ${data.length} event(s)`);

        if (nextCursor) {
          await cursorDbClient.saveLatestCursor(eventType, nextCursor);
        }

        const jobTime = Date.now() - jobStart;
        console.log(`✅ [EVENT JOB] Completed in ${jobTime}ms`);
        return {
          cursor: nextCursor,
          hasNextPage: hasNextPage || false,
        };
      }

      // No events found - return silently
      return {
        cursor: cursor,
        hasNextPage: hasNextPage || false,
      };
    } catch (error) {
      const jobTime = Date.now() - jobStart;
      console.error(
        `❌ [EVENT JOB] Error executing event job for ${eventType}:`
      );
      console.error(`   Processing time before error: ${jobTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      return {
        cursor: cursor,
        hasNextPage: false,
      };
    }
  }

  private async runEventJob(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    const pollStart = Date.now();

    try {
      // Poll for MarketResolved events
      const eventType = `${this.packageId}::lmsr_market::MarketResolved`;

      const cursor = await cursorDbClient.getLatestCursor(eventType);
      const result = await this.executeEventJob(eventType, cursor);

      // Schedule next poll - use shorter delay if there are more pages
      const delay = result.hasNextPage ? 0 : this.pollingIntervalMs;

      this.pollTimeout = global.setTimeout(() => {
        this.runEventJob();
      }, delay);
    } catch (error) {
      const pollTime = Date.now() - pollStart;
      console.error("❌ [POLL CYCLE] Error in market resolved event job:");
      console.error(`   Processing time before error: ${pollTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.error(`   Retrying after ${this.pollingIntervalMs}ms...`);
      // Retry after polling interval even on error
      this.pollTimeout = global.setTimeout(() => {
        this.runEventJob();
      }, this.pollingIntervalMs);
    }
  }

  /**
   * Start listening for MarketResolved events using polling
   */
  async start() {
    console.log("\n🚀 [START] Starting MarketResolvedHandler...");

    if (this.isRunning) {
      console.log("⚠️  [START] Market resolved handler already running");
      return;
    }

    console.log(
      "👂 [START] Starting market resolved handler (polling mode)..."
    );
    console.log(
      `   Event type: ${this.packageId}::lmsr_market::MarketResolved`
    );
    console.log(`   Polling interval: ${this.pollingIntervalMs}ms`);
    console.log(`   Package ID: ${this.packageId}`);

    this.isRunning = true;
    console.log("   ✅ Handler marked as running");
    console.log("   🔄 Starting first poll cycle...");
    this.runEventJob();

    console.log("✅ [START] Market resolved handler started successfully");
  }

  /**
   * Stop listening for MarketResolved events
   */
  async stop() {
    console.log("\n🛑 [STOP] Stopping MarketResolvedHandler...");

    if (!this.isRunning) {
      console.log("⚠️  [STOP] Handler was not running");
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
    console.log("✅ [STOP] Market resolved handler stopped successfully");
  }
}
