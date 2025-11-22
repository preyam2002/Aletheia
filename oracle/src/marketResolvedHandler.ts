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
    this.client = client;
    this.autoDistribution = autoDistribution;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
  }

  /**
   * Handle MarketResolved event - trigger automatic redemption and liquidity reclamation
   */
  private async handleMarketResolved(event: SuiEvent) {
    try {
      const eventData = event.parsedJson as {
        market_id: string;
        winning_outcome: number;
        winning_outcome_name: string;
        final_probability: number;
      };

      const marketId = eventData.market_id;

      // Skip if we've already processed this market
      if (this.processedMarkets.has(marketId)) {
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
        return;
      }

      const content = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = content.fields;
      const isResolved = fields.is_resolved as boolean;

      if (!isResolved) {
        return;
      }

      // Mark as processed immediately to avoid duplicate processing
      this.processedMarkets.add(marketId);

      // Trigger automatic distribution of winnings and liquidity reclamation
      try {
        await this.autoDistribution.distributeWinnings(marketId);
      } catch (distError) {
        console.error("❌ Error during automatic distribution:", distError instanceof Error ? distError.message : distError);
        // Remove from processed set so we can retry later
        this.processedMarkets.delete(marketId);
      }
    } catch (error) {
      console.error("❌ Error handling market resolved event:", error instanceof Error ? error.message : error);
    }
  }

  private async executeEventJob(
    eventType: string,
    cursor: EventId | null | undefined
  ): Promise<EventExecutionResult> {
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
        // Process events in sequence
        for (const event of data) {
          if (eventType.includes("MarketResolved")) {
            await this.handleMarketResolved(event);
          }
        }

        if (nextCursor) {
          await cursorDbClient.saveLatestCursor(eventType, nextCursor);
        }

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
      console.error(`❌ Error executing event job:`, error instanceof Error ? error.message : error);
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
      console.error("❌ Error in market resolved event job:", error instanceof Error ? error.message : error);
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
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    this.runEventJob();
  }

  /**
   * Stop listening for MarketResolved events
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
