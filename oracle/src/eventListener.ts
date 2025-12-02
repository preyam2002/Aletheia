import { SuiClient, SuiEvent, EventId } from "@mysten/sui/client";
import { EventEmitter } from "events";
import { logger } from "./utils/logger";

export interface ResolutionRequestedEvent {
  marketId: string;
  claim: string;
  evidenceCid: string;
  requestTime: number;
}

export class EventListener extends EventEmitter {
  private client: SuiClient;
  private packageId: string;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private lastCursor: EventId | null | undefined = null;

  constructor(
    client: SuiClient,
    packageId: string,
    pollingIntervalMs: number = 5000
  ) {
    super();
    this.client = client;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
  }

  async start() {
    if (this.isRunning) {
      return;
    }

    if (!this.packageId) {
      logger.error("❌ Package ID is required. Set PACKAGE_ID in .env file");
      throw new Error("Package ID is required. Set PACKAGE_ID in .env file");
    }

    this.isRunning = true;
    logger.info(
      `🚀 Starting event polling (every ${this.pollingIntervalMs}ms)`
    );

    // Start polling for events
    this.pollForEvents();
  }

  async stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    logger.info("✅ Event polling stopped");
  }

  private async pollForEvents() {
    if (!this.isRunning) {
      return;
    }

    try {
      const { data, hasNextPage, nextCursor } = await this.client.queryEvents({
        query: {
          MoveEventType: `${this.packageId}::lmsr_market::ResolutionRequested`,
        },
        cursor: this.lastCursor || undefined,
        order: "ascending",
      });

      // Process new events
      for (const event of data) {
        this.handleResolutionRequested(event);
      }

      // Update cursor for next poll
      if (nextCursor) {
        this.lastCursor = nextCursor;
      }

      // Schedule next poll
      const delay = hasNextPage ? 0 : this.pollingIntervalMs;
      setTimeout(() => this.pollForEvents(), delay);
    } catch (error) {
      logger.error(
        "❌ Error polling for events:",
        error instanceof Error ? error.message : error
      );

      // Retry after a delay
      setTimeout(() => {
        if (this.isRunning) {
          this.pollForEvents();
        }
      }, this.pollingIntervalMs);
    }
  }

  private handleResolutionRequested(event: SuiEvent) {
    const parsedJson = event.parsedJson as Record<string, unknown>;
    const parsedEvent: ResolutionRequestedEvent = {
      marketId: parsedJson.market_id as string,
      claim: parsedJson.statement as string,
      evidenceCid: parsedJson.walrus_cid as string,
      requestTime: Date.now(),
    };

    this.emit("resolutionRequested", parsedEvent);
  }
}
