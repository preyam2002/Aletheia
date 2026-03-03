import {
  SuiClient,
  SuiEvent,
  SuiEventFilter,
  EventId,
} from "@mysten/sui/client";
import { CursorClient } from "./cursorClient";
import {
  handleMarketCreatedEvents,
  handleSharesPurchasedEvents,
  handleSharesSoldEvents,
  handleMarketResolvedEvents,
  handleResolutionRequestedEvents,
  handleEarlyResolutionRequestedEvents,
  handleEarlyResolutionCompletedEvents,
  handleCommentPostedEvents,
  handleCommentUpvotedEvents,
  handleAccessPurchasedEvents,
  handleCommentDeletedEvents,
  handleCommentEditedEvents,
  handleSealedMarketCreatedEvents,
  handleSealedTradeExecutedEvents,
  handleSealedMarketResolvedEvents,
  handleFeeCollectedEvents,
  handleFeesWithdrawnEvents,
  handleOracleCreatedEvents,
  handleOracleRegisteredEvents,
  handleResolutionRecordedEvents,
  handleOracleReputationUpdatedEvents,
  handleAdminAddedEvents,
  handleAdminRemovedEvents,
} from "./eventHandlers";

interface EventTracker {
  type: string;
  filter: SuiEventFilter;
  handler: (events: SuiEvent[], client: SuiClient) => Promise<void>;
}

interface EventExecutionResult {
  cursor: EventId | null | undefined;
  hasNextPage: boolean;
}

export class EventIndexer {
  private client: SuiClient;
  private packageId: string;
  private cursorClient: CursorClient;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private eventTrackers: EventTracker[];
  private maxRetries: number = 3;
  private retryDelayMs: number = 1000;

  // Public getter for status
  getStatus() {
    return {
      isRunning: this.isRunning,
      packageId: this.packageId,
      pollingIntervalMs: this.pollingIntervalMs,
      eventTypesTracked: this.eventTrackers.length,
      eventTypes: this.eventTrackers.map((t) => t.type),
    };
  }

  constructor(
    client: SuiClient,
    packageId: string,
    pollingIntervalMs: number = 5000
  ) {
    this.client = client;
    this.packageId = packageId;
    this.cursorClient = new CursorClient();
    this.pollingIntervalMs = pollingIntervalMs;

    // Define events to track
    this.eventTrackers = [
      // Unified LMSR Market events (supports both binary and multi-outcome)
      {
        type: `${packageId}::lmsr_market::MarketCreated`,
        filter: {
          MoveEventType: `${packageId}::lmsr_market::MarketCreated`,
        },
        handler: handleMarketCreatedEvents,
      },
      {
        type: `${packageId}::lmsr_market::SharesPurchased`,
        filter: {
          MoveEventType: `${packageId}::lmsr_market::SharesPurchased`,
        },
        handler: handleSharesPurchasedEvents,
      },
      {
        type: `${packageId}::lmsr_market::SharesSold`,
        filter: {
          MoveEventType: `${packageId}::lmsr_market::SharesSold`,
        },
        handler: handleSharesSoldEvents,
      },
      {
        type: `${packageId}::lmsr_market::MarketResolved`,
        filter: {
          MoveEventType: `${packageId}::lmsr_market::MarketResolved`,
        },
        handler: handleMarketResolvedEvents,
      },
      {
        type: `${packageId}::lmsr_market::ResolutionRequested`,
        filter: {
          MoveEventType: `${packageId}::lmsr_market::ResolutionRequested`,
        },
        handler: handleResolutionRequestedEvents,
      },
      {
        type: `${packageId}::early_resolution::EarlyResolutionRequested`,
        filter: {
          MoveEventType: `${packageId}::early_resolution::EarlyResolutionRequested`,
        },
        handler: handleEarlyResolutionRequestedEvents,
      },
      {
        type: `${packageId}::early_resolution::EarlyResolutionCompleted`,
        filter: {
          MoveEventType: `${packageId}::early_resolution::EarlyResolutionCompleted`,
        },
        handler: handleEarlyResolutionCompletedEvents,
      },
      {
        type: `${packageId}::encrypted_comments::CommentPosted`,
        filter: {
          MoveEventType: `${packageId}::encrypted_comments::CommentPosted`,
        },
        handler: handleCommentPostedEvents,
      },
      {
        type: `${packageId}::encrypted_comments::CommentUpvoted`,
        filter: {
          MoveEventType: `${packageId}::encrypted_comments::CommentUpvoted`,
        },
        handler: handleCommentUpvotedEvents,
      },
      {
        type: `${packageId}::encrypted_comments::AccessPurchased`,
        filter: {
          MoveEventType: `${packageId}::encrypted_comments::AccessPurchased`,
        },
        handler: handleAccessPurchasedEvents,
      },
      {
        type: `${packageId}::encrypted_comments::CommentDeleted`,
        filter: {
          MoveEventType: `${packageId}::encrypted_comments::CommentDeleted`,
        },
        handler: handleCommentDeletedEvents,
      },
      {
        type: `${packageId}::encrypted_comments::CommentEdited`,
        filter: {
          MoveEventType: `${packageId}::encrypted_comments::CommentEdited`,
        },
        handler: handleCommentEditedEvents,
      },
      // Sealed LMSR market events (privacy-preserving markets)
      {
        type: `${packageId}::sealed_lmsr::SealedMarketCreated`,
        filter: {
          MoveEventType: `${packageId}::sealed_lmsr::SealedMarketCreated`,
        },
        handler: handleSealedMarketCreatedEvents,
      },
      {
        type: `${packageId}::sealed_lmsr::SealedTradeExecuted`,
        filter: {
          MoveEventType: `${packageId}::sealed_lmsr::SealedTradeExecuted`,
        },
        handler: handleSealedTradeExecutedEvents,
      },
      {
        type: `${packageId}::sealed_lmsr::SealedMarketResolved`,
        filter: {
          MoveEventType: `${packageId}::sealed_lmsr::SealedMarketResolved`,
        },
        handler: handleSealedMarketResolvedEvents,
      },
      // Protocol Treasury events
      {
        type: `${packageId}::protocol_treasury::FeeCollected`,
        filter: {
          MoveEventType: `${packageId}::protocol_treasury::FeeCollected`,
        },
        handler: handleFeeCollectedEvents,
      },
      {
        type: `${packageId}::protocol_treasury::FeesWithdrawn`,
        filter: {
          MoveEventType: `${packageId}::protocol_treasury::FeesWithdrawn`,
        },
        handler: handleFeesWithdrawnEvents,
      },
      // Oracle events
      {
        type: `${packageId}::oracle::OracleCreated`,
        filter: {
          MoveEventType: `${packageId}::oracle::OracleCreated`,
        },
        handler: handleOracleCreatedEvents,
      },
      {
        type: `${packageId}::oracle_reputation::OracleRegistered`,
        filter: {
          MoveEventType: `${packageId}::oracle_reputation::OracleRegistered`,
        },
        handler: handleOracleRegisteredEvents,
      },
      {
        type: `${packageId}::oracle_reputation::ResolutionRecorded`,
        filter: {
          MoveEventType: `${packageId}::oracle_reputation::ResolutionRecorded`,
        },
        handler: handleResolutionRecordedEvents,
      },
      {
        type: `${packageId}::oracle_reputation::OracleReputationUpdated`,
        filter: {
          MoveEventType: `${packageId}::oracle_reputation::OracleReputationUpdated`,
        },
        handler: handleOracleReputationUpdatedEvents,
      },
      // Admin events
      {
        type: `${packageId}::admin::AdminAdded`,
        filter: {
          MoveEventType: `${packageId}::admin::AdminAdded`,
        },
        handler: handleAdminAddedEvents,
      },
      {
        type: `${packageId}::admin::AdminRemoved`,
        filter: {
          MoveEventType: `${packageId}::admin::AdminRemoved`,
        },
        handler: handleAdminRemovedEvents,
      },
    ];
  }

  async processAllEventsOnce() {
    console.log(`[Cron] Starting batch event processing...`);
    const results = await Promise.all(
      this.eventTrackers.map(async (tracker) => {
        try {
          const cursor = await this.cursorClient.getLatestCursor(tracker.type);
          return await this.executeEventJob(tracker, cursor);
        } catch (error) {
          console.error(`Error processing ${tracker.type}:`, error);
          return null;
        }
      })
    );
    return results;
  }

  async start() {
    if (this.isRunning) {
      console.warn("⚠️  [EVENT INDEXER] Event indexer is already running");
      return;
    }

    this.isRunning = true;

    // Start polling for each event type
    for (const tracker of this.eventTrackers) {
      this.runEventJob(tracker);
    }

    console.log(
      `✅ [EVENT INDEXER] Started - monitoring ${this.eventTrackers.length} event type(s)`
    );
  }

  private isNetworkError(error: unknown): boolean {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return (
        message.includes("fetch failed") ||
        message.includes("network") ||
        message.includes("econnrefused") ||
        message.includes("etimedout") ||
        message.includes("enotfound") ||
        message.includes("econnreset") ||
        message.includes("504") ||
        message.includes("gateway timeout") ||
        message.includes("unexpected status code")
      );
    }
    return false;
  }

  private async executeEventJob(
    tracker: EventTracker,
    cursor: EventId | null | undefined,
    retryCount: number = 0
  ): Promise<EventExecutionResult> {
    const jobStart = Date.now();

    try {
      const { data, hasNextPage, nextCursor } = await this.client.queryEvents({
        query: tracker.filter,
        cursor: cursor || undefined,
        order: "ascending",
        limit: 50, // Limit to prevent timeouts on large queries
      });

      if (data.length > 0) {
        try {
          await tracker.handler(data, this.client);
        } catch (handlerError) {
          console.error(
            `❌ [EVENT INDEXER] Handler failed for ${tracker.type}:`
          );
          console.error(
            `   Error: ${
              handlerError instanceof Error
                ? handlerError.message
                : String(handlerError)
            }`
          );
          if (handlerError instanceof Error && handlerError.stack) {
            console.error(`   Stack: ${handlerError.stack}`);
          }
          throw handlerError; // Re-throw to be caught by outer try-catch
        }

        if (nextCursor) {
          try {
            await this.cursorClient.saveLatestCursor(tracker.type, nextCursor);
          } catch (cursorError) {
            console.error(
              `❌ [EVENT INDEXER] Cursor save failed for ${tracker.type}:`
            );
            console.error(
              `   Error: ${
                cursorError instanceof Error
                  ? cursorError.message
                  : String(cursorError)
              }`
            );
            // Don't throw - cursor save failure shouldn't stop processing
          }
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
      const jobTime = Date.now() - jobStart;
      const isNetworkErr = this.isNetworkError(error);

      // Retry network errors with exponential backoff
      if (isNetworkErr && retryCount < this.maxRetries) {
        const delay = this.retryDelayMs * Math.pow(2, retryCount);
        console.warn(
          `⚠️  [EVENT INDEXER] Network error for ${tracker.type} (attempt ${
            retryCount + 1
          }/${this.maxRetries + 1}):`
        );
        if (error instanceof Error) {
          console.warn(`   Error: ${error.message}`);
        }
        console.warn(`   🔄 Retrying in ${delay}ms...`);

        // Wait before retry
        await new Promise((resolve) => setTimeout(resolve, delay));

        // Retry the query
        return this.executeEventJob(tracker, cursor, retryCount + 1);
      }

      // Log error (either non-network error or max retries exceeded)
      const isGatewayTimeout = error instanceof Error &&
        (error.message.includes("504") || error.message.includes("gateway timeout"));

      console.error(
        `❌ [EVENT INDEXER] ${isGatewayTimeout ? 'Gateway Timeout' : 'Error'} executing event job for ${tracker.type}:`
      );
      console.error(`   Processing time before error: ${jobTime}ms`);
      if (isNetworkErr) {
        if (isGatewayTimeout) {
          console.error(`   🚪 Gateway timeout after ${retryCount + 1} attempts - RPC endpoint may be overloaded`);
        } else {
          console.error(`   Network error after ${retryCount + 1} retries`);
        }
      }
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        if (!isNetworkErr) {
          console.error(`   Error stack: ${error.stack}`);
        }
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }

      // For network errors that exceeded max retries, return cursor unchanged
      // so we can retry later. For other errors, also preserve cursor.
      return {
        cursor: cursor,
        hasNextPage: false,
      };
    }
  }

  private async runEventJob(tracker: EventTracker): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      const cursor = await this.cursorClient.getLatestCursor(tracker.type);
      const result = await this.executeEventJob(tracker, cursor);

      // Schedule next poll
      const delay = result.hasNextPage ? 0 : this.pollingIntervalMs;
      global.setTimeout(() => {
        this.runEventJob(tracker);
      }, delay);
    } catch (error) {
      console.error(
        `❌ [EVENT INDEXER] Unexpected error in event job for ${tracker.type}:`
      );
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      // Retry after polling interval even on error
      global.setTimeout(() => {
        this.runEventJob(tracker);
      }, this.pollingIntervalMs);
    }
  }

  stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    console.log("✅ [EVENT INDEXER] Stopped");
  }
}
