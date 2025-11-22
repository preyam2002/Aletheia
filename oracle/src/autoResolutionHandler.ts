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
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
  }

  /**
   * Check for markets that need resolution
   */
  private async checkMarketsForResolution() {
    try {
      // Query MarketCreated events to find all markets
      const eventType = `${this.packageId}::lmsr_market::MarketCreated`;

      const { data: events } = await this.client.queryEvents({
        query: {
          MoveEventType: eventType,
        },
        limit: 50, // Query up to 50 markets at a time
        order: "descending", // Get most recent first
      });

      if (events.length === 0) {
        return;
      }

      const currentTime = Date.now();

      for (const event of events) {
        const eventData = event.parsedJson as {
          market_id: string;
          statement: string;
        };
        const marketId = eventData.market_id;

        // Skip if we've already requested resolution for this market
        if (this.processedMarkets.has(marketId)) {
          continue;
        }

        // Fetch the market object to check its current state
        try {
          const marketObject = await this.client.getObject({
            id: marketId,
            options: {
              showContent: true,
            },
          });

          if (!marketObject.data || !("content" in marketObject.data)) {
            continue;
          }

          const content = marketObject.data.content as {
            fields: Record<string, unknown>;
          };
          const fields = content.fields;

          const isResolved = fields.is_resolved as boolean;
          const resolveTime = parseInt(fields.resolve_time as string);

          // Skip if already resolved
          if (isResolved) {
            continue;
          }

          // Check if resolve_time has passed
          if (currentTime >= resolveTime) {
            await this.requestResolution(marketId);
            this.processedMarkets.add(marketId);
          }
        } catch (error) {
          // Continue with next market
          continue;
        }
      }
    } catch (error) {
      console.error(
        "❌ Error checking markets for resolution:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Check if resolution has already been requested for a market
   */
  private async hasResolutionBeenRequested(marketId: string): Promise<boolean> {
    try {
      const eventType = `${this.packageId}::lmsr_market::ResolutionRequested`;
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
    try {
      // Double-check market state before attempting transaction
      const marketObject = await this.client.getObject({
        id: marketId,
        options: {
          showContent: true,
        },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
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
        this.processedMarkets.add(marketId); // Mark as processed
        return;
      }

      // Check if resolution has already been requested
      const alreadyRequested = await this.hasResolutionBeenRequested(marketId);

      if (alreadyRequested) {
        this.processedMarkets.add(marketId); // Mark as processed
        return;
      }

      // Retry logic to handle blockchain timestamp lag
      // The blockchain's epoch_timestamp_ms() can lag behind local time
      let retries = 0;
      const maxRetries = 12; // Try for up to 1 minute (12 * 5 seconds)
      const retryDelay = 5000; // 5 seconds between retries

      while (retries < maxRetries) {
        const tx = new Transaction();

        tx.moveCall({
          target: `${this.packageId}::lmsr_market::request_resolution`,
          arguments: [tx.object(marketId)],
        });

        try {
          await this.client.signAndExecuteTransaction({
            signer: this.keypair,
            transaction: tx,
          });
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
      if (error instanceof Error) {
        // Check if it's the "not resolved yet" error (abort code 2) - timestamp sync issue
        if (
          error.message.includes("MoveAbort") &&
          error.message.includes("2")
        ) {
          this.processedMarkets.delete(marketId); // Remove so it can be retried
          return; // Don't throw, allow next poll to retry
        }

        // Check if it's the "already resolved" error (abort code 3)
        if (
          error.message.includes("MoveAbort") &&
          (error.message.includes("3") ||
            error.message.includes("EMarketAlreadyResolved"))
        ) {
          this.processedMarkets.add(marketId); // Mark as processed to avoid retrying
          return;
        }
      }
      console.error(
        `❌ Error requesting resolution for market:`,
        error instanceof Error ? error.message : error
      );
      // Remove from processed set so we can retry later
      this.processedMarkets.delete(marketId);
    }
  }

  /**
   * Run the polling job
   */
  private async runPollingJob(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      await this.checkMarketsForResolution();
    } catch (error) {
      console.error(
        "❌ Error in auto-resolution polling job:",
        error instanceof Error ? error.message : error
      );
    }

    // Schedule next poll
    this.pollTimeout = global.setTimeout(() => {
      this.runPollingJob();
    }, this.pollingIntervalMs);
  }

  /**
   * Start the auto-resolution handler
   */
  async start() {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    this.runPollingJob();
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
