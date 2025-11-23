import { SuiClient, SuiEvent } from "@mysten/sui/client";
import { AutoDistributionService } from "./autoDistribution";
import { BaseEventPollingHandler } from "./utils/baseEventPollingHandler";
import { fetchMarketFromMongo, isMarketResolved } from "./utils/marketData";
import { logger } from "./utils/logger";

export class MarketResolvedHandler extends BaseEventPollingHandler {
  private autoDistribution: AutoDistributionService;
  private processedMarkets: Set<string> = new Set(); // Track markets we've already processed

  constructor(
    client: SuiClient,
    autoDistribution: AutoDistributionService,
    packageId: string,
    pollingIntervalMs: number = 10000 // Default 10 seconds
  ) {
    super(client, packageId, pollingIntervalMs);
    this.autoDistribution = autoDistribution;
  }

  protected getEventTypes(): string[] {
    return [`${this.packageId}::lmsr_market::MarketResolved`];
  }

  protected async handleEvent(
    eventType: string,
    event: SuiEvent
  ): Promise<void> {
    if (eventType.includes("MarketResolved")) {
      await this.handleMarketResolved(event);
    }
  }

  /**
   * Handle MarketResolved event - trigger automatic redemption and liquidity reclamation
   */
  private async handleMarketResolved(event: SuiEvent): Promise<void> {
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
      try {
        const marketData = await fetchMarketFromMongo(marketId);
        if (!isMarketResolved(marketData)) {
          return;
        }
      } catch {
        return; // Market not found or invalid
      }

      // Mark as processed immediately to avoid duplicate processing
      this.processedMarkets.add(marketId);

      // Trigger automatic distribution of winnings and liquidity reclamation
      try {
        await this.autoDistribution.distributeWinnings(marketId);
      } catch {
        logger.error("❌ Error during automatic distribution");
        // Remove from processed set so we can retry later
        this.processedMarkets.delete(marketId);
      }
    } catch (error) {
      logger.error(
        "❌ Error handling market resolved event:",
        error instanceof Error ? error.message : error
      );
    }
  }
}
