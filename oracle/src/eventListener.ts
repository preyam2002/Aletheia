import { SuiClient, SuiEvent } from "@mysten/sui/client";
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
  private isRunning: boolean = false;
  private unsubscribe: (() => Promise<boolean>) | null = null;

  constructor(client: SuiClient, packageId: string) {
    super();
    this.client = client;
    this.packageId = packageId;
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

    // Subscribe to Sui events (don't await - let it run in background)
    this.subscribeToEvents().catch((error) => {
      logger.error("❌ Subscription error (will retry):", error instanceof Error ? error.message : error);
      this.isRunning = false;
      // Retry after 5 seconds
      setTimeout(() => {
        if (!this.isRunning) {
          this.start().catch((err) => logger.error("Retry error:", err));
        }
      }, 5000);
    });
  }

  async stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.unsubscribe) {
      await this.unsubscribe().catch(() => {
        // Silent fail
      });
      this.unsubscribe = null;
    }
  }

  private async subscribeToEvents() {
    try {
      const subscriptionPromise = this.client.subscribeEvent({
        filter: {
          MoveEventType: `${this.packageId}::lmsr_market::ResolutionRequested`,
        },
        onMessage: (event) => {
          this.handleResolutionRequested(event);
        },
      });

      this.unsubscribe = await subscriptionPromise;
    } catch (error) {
      logger.error("❌ Error subscribing to events:", error instanceof Error ? error.message : error);
      this.isRunning = false;
      throw error;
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
