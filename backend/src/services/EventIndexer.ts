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
  handleMarketResolvedEvents,
  handleEarlyResolutionRequestedEvents,
  handleEarlyResolutionCompletedEvents,
  handleCommentPostedEvents,
  handleCommentUpvotedEvents,
  handleCommentPurchasedEvents,
  handleCommentDeletedEvents,
  handleMultiOutcomeMarketCreatedEvents,
  handleMultiOutcomeSharesPurchasedEvents,
  handleMultiOutcomeMarketResolvedEvents,
  handleYieldingMarketCreatedEvents,
  handleYieldingSharesPurchasedEvents,
  handleYieldingMarketResolvedEvents,
  handleWinningsRedeemedEvents,
  handleYieldRedeemedEvents,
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
      {
        type: `${packageId}::lmsr_simple::MarketCreated`,
        filter: {
          MoveEventType: `${packageId}::lmsr_simple::MarketCreated`,
        },
        handler: handleMarketCreatedEvents,
      },
      {
        type: `${packageId}::lmsr_simple::SharesPurchased`,
        filter: {
          MoveEventType: `${packageId}::lmsr_simple::SharesPurchased`,
        },
        handler: handleSharesPurchasedEvents,
      },
      {
        type: `${packageId}::lmsr_simple::MarketResolved`,
        filter: {
          MoveEventType: `${packageId}::lmsr_simple::MarketResolved`,
        },
        handler: handleMarketResolvedEvents,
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
      // Multi-outcome market events
      {
        type: `${packageId}::multi_outcome_lmsr::MarketCreated`,
        filter: {
          MoveEventType: `${packageId}::multi_outcome_lmsr::MarketCreated`,
        },
        handler: handleMultiOutcomeMarketCreatedEvents,
      },
      {
        type: `${packageId}::multi_outcome_lmsr::SharesPurchased`,
        filter: {
          MoveEventType: `${packageId}::multi_outcome_lmsr::SharesPurchased`,
        },
        handler: handleMultiOutcomeSharesPurchasedEvents,
      },
      {
        type: `${packageId}::multi_outcome_lmsr::MarketResolved`,
        filter: {
          MoveEventType: `${packageId}::multi_outcome_lmsr::MarketResolved`,
        },
        handler: handleMultiOutcomeMarketResolvedEvents,
      },
      // Yielding market events
      {
        type: `${packageId}::yielding_market::MarketCreated`,
        filter: {
          MoveEventType: `${packageId}::yielding_market::MarketCreated`,
        },
        handler: handleYieldingMarketCreatedEvents,
      },
      {
        type: `${packageId}::yielding_market::SharesPurchased`,
        filter: {
          MoveEventType: `${packageId}::yielding_market::SharesPurchased`,
        },
        handler: handleYieldingSharesPurchasedEvents,
      },
      {
        type: `${packageId}::yielding_market::MarketResolved`,
        filter: {
          MoveEventType: `${packageId}::yielding_market::MarketResolved`,
        },
        handler: handleYieldingMarketResolvedEvents,
      },
      {
        type: `${packageId}::yielding_market::WinningsRedeemed`,
        filter: {
          MoveEventType: `${packageId}::yielding_market::WinningsRedeemed`,
        },
        handler: handleWinningsRedeemedEvents,
      },
      {
        type: `${packageId}::yielding_market::YieldRedeemed`,
        filter: {
          MoveEventType: `${packageId}::yielding_market::YieldRedeemed`,
        },
        handler: handleYieldRedeemedEvents,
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
    console.log(`   Event types to track:`);
    this.eventTrackers.forEach((tracker, index) => {
      console.log(`     ${index + 1}. ${tracker.type}`);
    });

    this.isRunning = true;
    console.log("   ✅ Indexer marked as running");

    // Start polling for each event type
    console.log("   🔄 Starting event jobs for each event type...");
    for (const tracker of this.eventTrackers) {
      this.runEventJob(tracker);
    }

    console.log("✅ [EVENT INDEXER] Event indexer started successfully");
  }

  private async executeEventJob(
    tracker: EventTracker,
    cursor: EventId | null | undefined
  ): Promise<EventExecutionResult> {
    const jobStart = Date.now();

    try {
      const queryStart = Date.now();
      const { data, hasNextPage, nextCursor } = await this.client.queryEvents({
        query: tracker.filter,
        cursor: cursor || undefined,
        order: "ascending",
      });
      const queryTime = Date.now() - queryStart;

      // Only log when events are found
      if (data.length > 0) {
        console.log(
          `🔍 [EVENT INDEXER] Executing event job for: ${tracker.type}`
        );
        console.log(
          `   Cursor: ${
            cursor ? JSON.stringify(cursor) : "null (starting from beginning)"
          }`
        );
        console.log(`   ✅ Query completed in ${queryTime}ms`);
        console.log(`   Events found: ${data.length}`);
        console.log(`   Has next page: ${hasNextPage}`);
        console.log(
          `   Next cursor: ${nextCursor ? JSON.stringify(nextCursor) : "null"}`
        );
        console.log(`   📋 Processing ${data.length} event(s)...`);
        const handlerStart = Date.now();
        await tracker.handler(data, this.client);
        const handlerTime = Date.now() - handlerStart;
        console.log(`   ✅ Handler completed in ${handlerTime}ms`);

        if (nextCursor) {
          console.log(`   💾 Saving cursor to database...`);
          const saveStart = Date.now();
          await this.cursorClient.saveLatestCursor(tracker.type, nextCursor);
          const saveTime = Date.now() - saveStart;
          console.log(`   ✅ Cursor saved in ${saveTime}ms`);
        }

        const jobTime = Date.now() - jobStart;
        console.log(`✅ [EVENT INDEXER] Event job completed in ${jobTime}ms`);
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
        `❌ [EVENT INDEXER] Error executing event job for ${tracker.type}:`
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

  private async runEventJob(tracker: EventTracker): Promise<void> {
    if (!this.isRunning) {
      console.log(
        `⏸️  [EVENT INDEXER] Indexer not running, skipping job for ${tracker.type}`
      );
      return;
    }

    try {
      const cursor = await this.cursorClient.getLatestCursor(tracker.type);
      const result = await this.executeEventJob(tracker, cursor);

      // Schedule next poll
      const delay = result.hasNextPage ? 0 : this.pollingIntervalMs;
      // Only log scheduling when there are more pages to process immediately
      if (result.hasNextPage) {
        console.log(
          `   ⏰ Scheduling next poll in ${delay}ms (immediate - more pages)`
        );
      }
      global.setTimeout(() => {
        this.runEventJob(tracker);
      }, delay);
    } catch (error) {
      console.error(
        `❌ [EVENT INDEXER] Error in event job for ${tracker.type}:`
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
