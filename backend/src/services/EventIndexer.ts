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
  handleCommentPurchasedEvents,
  handleCommentDeletedEvents,
  handlePurchaserKeyStoredEvents,
  handleSealedMarketCreatedEvents,
  handleSealedTradeExecutedEvents,
  handleSealedMarketResolvedEvents,
  handleFeeCollectedEvents,
  handleFeesWithdrawnEvents,
  handleOracleCreatedEvents,
  handleOracleRegisteredEvents,
  handleResolutionRecordedEvents,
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
    console.log("🔧 [EVENT INDEXER] Initializing EventIndexer...");
    this.client = client;
    this.packageId = packageId;
    this.cursorClient = new CursorClient();
    this.pollingIntervalMs = pollingIntervalMs;
    console.log(`   Package ID: ${packageId}`);
    console.log(`   Polling Interval: ${pollingIntervalMs}ms`);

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
        type: `${packageId}::comments::CommentPosted`,
        filter: {
          MoveEventType: `${packageId}::comments::CommentPosted`,
        },
        handler: handleCommentPostedEvents,
      },
      {
        type: `${packageId}::comments::CommentUpvoted`,
        filter: {
          MoveEventType: `${packageId}::comments::CommentUpvoted`,
        },
        handler: handleCommentUpvotedEvents,
      },
      {
        type: `${packageId}::comments::CommentPurchased`,
        filter: {
          MoveEventType: `${packageId}::comments::CommentPurchased`,
        },
        handler: handleCommentPurchasedEvents,
      },
      {
        type: `${packageId}::comments::CommentDeleted`,
        filter: {
          MoveEventType: `${packageId}::comments::CommentDeleted`,
        },
        handler: handleCommentDeletedEvents,
      },
      {
        type: `${packageId}::comments::PurchaserKeyStored`,
        filter: {
          MoveEventType: `${packageId}::comments::PurchaserKeyStored`,
        },
        handler: handlePurchaserKeyStoredEvents,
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
    console.log(`   Tracking ${this.eventTrackers.length} event type(s)`);
    console.log("✅ [EVENT INDEXER] EventIndexer initialized");
  }

  async start() {
    console.log("\n🚀 [EVENT INDEXER] Starting EventIndexer...");

    if (this.isRunning) {
      console.warn("⚠️  [EVENT INDEXER] Event indexer is already running");
      return;
    }

    console.log("📡 [EVENT INDEXER] Starting event indexer...");
    console.log(`   Package ID: ${this.packageId}`);
    console.log(`   Polling interval: ${this.pollingIntervalMs}ms`);
    console.log(`   Max retries: ${this.maxRetries}`);
    console.log(`   Retry delay: ${this.retryDelayMs}ms`);
    console.log(`   Event types to track: ${this.eventTrackers.length}`);
    this.eventTrackers.forEach((tracker, index) => {
      console.log(`     ${index + 1}. ${tracker.type}`);
      console.log(`        Filter: ${JSON.stringify(tracker.filter)}`);
    });

    this.isRunning = true;
    console.log("   ✅ Indexer marked as running");

    // Start polling for each event type
    console.log("   🔄 Starting event jobs for each event type...");
    for (const tracker of this.eventTrackers) {
      console.log(`   🚀 Launching job for: ${tracker.type}`);
      this.runEventJob(tracker);
    }

    console.log("✅ [EVENT INDEXER] Event indexer started successfully");
    console.log(`   📊 Monitoring ${this.eventTrackers.length} event type(s)`);
    console.log(`   ⏰ Polling every ${this.pollingIntervalMs}ms`);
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
        message.includes("econnreset")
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
      // Log query attempt
      console.log(`🔍 [EVENT INDEXER] Querying events for: ${tracker.type}`);
      console.log(`   Filter: ${JSON.stringify(tracker.filter)}`);
      console.log(
        `   Cursor: ${
          cursor ? JSON.stringify(cursor) : "null (starting from beginning)"
        }`
      );

      const queryStart = Date.now();
      const { data, hasNextPage, nextCursor } = await this.client.queryEvents({
        query: tracker.filter,
        cursor: cursor || undefined,
        order: "ascending",
      });
      const queryTime = Date.now() - queryStart;

      // Always log query results
      console.log(`   ✅ Query completed in ${queryTime}ms`);
      console.log(`   Events found: ${data.length}`);
      console.log(`   Has next page: ${hasNextPage}`);
      console.log(
        `   Next cursor: ${nextCursor ? JSON.stringify(nextCursor) : "null"}`
      );

      if (data.length > 0) {
        console.log(`   📋 Processing ${data.length} event(s)...`);

        // Log sample event structure for debugging
        if (data.length > 0) {
          const sampleEvent = data[0];
          console.log(`   📋 Sample event structure:`);
          console.log(`      - Event ID: ${sampleEvent.id?.eventSeq || "N/A"}`);
          console.log(
            `      - TX Digest: ${sampleEvent.id?.txDigest || "N/A"}`
          );
          console.log(`      - Timestamp: ${sampleEvent.timestampMs || "N/A"}`);
          console.log(`      - Type: ${sampleEvent.type || "N/A"}`);
          if (sampleEvent.parsedJson) {
            console.log(
              `      - Parsed JSON keys: ${Object.keys(
                sampleEvent.parsedJson
              ).join(", ")}`
            );
            // Log first few fields of parsed JSON (truncate long values)
            const parsed = sampleEvent.parsedJson as Record<string, unknown>;
            const sampleFields = Object.entries(parsed)
              .slice(0, 5)
              .map(([key, value]) => {
                const valStr = String(value);
                return `${key}: ${
                  valStr.length > 50 ? valStr.substring(0, 50) + "..." : valStr
                }`;
              })
              .join(", ");
            console.log(`      - Sample fields: ${sampleFields}`);
          }
        }

        const handlerStart = Date.now();
        try {
          await tracker.handler(data, this.client);
          const handlerTime = Date.now() - handlerStart;
          console.log(`   ✅ Handler completed in ${handlerTime}ms`);
        } catch (handlerError) {
          const handlerTime = Date.now() - handlerStart;
          console.error(`   ❌ Handler failed after ${handlerTime}ms`);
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
          console.log(`   💾 Saving cursor to database...`);
          const saveStart = Date.now();
          try {
            await this.cursorClient.saveLatestCursor(tracker.type, nextCursor);
            const saveTime = Date.now() - saveStart;
            console.log(`   ✅ Cursor saved in ${saveTime}ms`);
          } catch (cursorError) {
            const saveTime = Date.now() - saveStart;
            console.error(`   ❌ Cursor save failed after ${saveTime}ms`);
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

        const jobTime = Date.now() - jobStart;
        console.log(`✅ [EVENT INDEXER] Event job completed in ${jobTime}ms`);
        return {
          cursor: nextCursor,
          hasNextPage: hasNextPage || false,
        };
      } else {
        // Log when no events found (but less verbosely)
        const jobTime = Date.now() - jobStart;
        console.log(`   ℹ️  No new events found (query took ${jobTime}ms)`);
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
      console.error(
        `❌ [EVENT INDEXER] Error executing event job for ${tracker.type}:`
      );
      console.error(`   Processing time before error: ${jobTime}ms`);
      if (isNetworkErr) {
        console.error(`   Network error after ${retryCount + 1} retries`);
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
      console.log(
        `⏸️  [EVENT INDEXER] Indexer not running, skipping job for ${tracker.type}`
      );
      return;
    }

    try {
      console.log(`🔄 [EVENT INDEXER] Starting event job for: ${tracker.type}`);
      const cursorStart = Date.now();
      const cursor = await this.cursorClient.getLatestCursor(tracker.type);
      const cursorTime = Date.now() - cursorStart;
      console.log(
        `   📍 Retrieved cursor in ${cursorTime}ms: ${
          cursor ? JSON.stringify(cursor) : "null (no previous cursor)"
        }`
      );

      const result = await this.executeEventJob(tracker, cursor);

      // Schedule next poll
      const delay = result.hasNextPage ? 0 : this.pollingIntervalMs;
      if (result.hasNextPage) {
        console.log(
          `   ⏰ Scheduling next poll in ${delay}ms (immediate - more pages)`
        );
      } else {
        console.log(
          `   ⏰ Scheduling next poll in ${delay}ms (normal interval)`
        );
      }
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
      console.error(`   🔄 Retrying after ${this.pollingIntervalMs}ms...`);
      // Retry after polling interval even on error
      global.setTimeout(() => {
        this.runEventJob(tracker);
      }, this.pollingIntervalMs);
    }
  }

  stop() {
    console.log("\n🛑 [EVENT INDEXER] Stopping EventIndexer...");

    if (!this.isRunning) {
      console.log("⚠️  [EVENT INDEXER] Event indexer was not running");
      return;
    }

    console.log("   Marking indexer as stopped...");
    this.isRunning = false;
    console.log("✅ [EVENT INDEXER] Event indexer stopped successfully");
  }
}
