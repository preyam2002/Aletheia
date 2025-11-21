import { SuiClient, SuiEvent } from "@mysten/sui/client";
import { EventEmitter } from "events";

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
    console.log("🔧 [EVENT LISTENER] Initializing EventListener...");
    this.client = client;
    this.packageId = packageId;
    console.log(`   Package ID: ${packageId}`);
    console.log("✅ [EVENT LISTENER] EventListener initialized");
  }

  async start() {
    console.log("\n🚀 [EVENT LISTENER] Starting EventListener...");
    
    if (this.isRunning) {
      console.log("⚠️  [EVENT LISTENER] Event listener already running");
      return;
    }

    if (!this.packageId) {
      console.error("❌ [EVENT LISTENER] Package ID is required. Set PACKAGE_ID in .env file");
      throw new Error("Package ID is required. Set PACKAGE_ID in .env file");
    }

    this.isRunning = true;
    console.log("🎧 [EVENT LISTENER] Event listener started");
    console.log(`   Package ID: ${this.packageId}`);
    console.log(`   Event type: ${this.packageId}::lmsr_market::ResolutionRequested`);

    // Subscribe to Sui events (don't await - let it run in background)
    this.subscribeToEvents().catch((error) => {
      console.error("❌ [EVENT LISTENER] Subscription error (will retry):");
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      this.isRunning = false;
      // Retry after 5 seconds
      console.log("   🔄 Retrying subscription in 5 seconds...");
      setTimeout(() => {
        if (!this.isRunning) {
          console.log("🔄 [EVENT LISTENER] Retrying subscription...");
          this.start().catch(console.error);
        }
      }, 5000);
    });
  }

  async stop() {
    console.log("\n🛑 [EVENT LISTENER] Stopping EventListener...");
    
    if (!this.isRunning) {
      console.log("⚠️  [EVENT LISTENER] Event listener was not running");
      return;
    }

    console.log("   Marking listener as stopped...");
    this.isRunning = false;

    if (this.unsubscribe) {
      console.log("   Unsubscribing from events...");
      await this.unsubscribe().catch((err) => {
        console.error("   ❌ Error unsubscribing:");
        if (err instanceof Error) {
          console.error(`      Error message: ${err.message}`);
        } else {
          console.error(`      Error: ${JSON.stringify(err)}`);
        }
      });
      this.unsubscribe = null;
      console.log("   ✅ Unsubscribed successfully");
    } else {
      console.log("   ℹ️  No active subscription to unsubscribe from");
    }

    console.log("✅ [EVENT LISTENER] Event listener stopped successfully");
  }

  private async subscribeToEvents() {
    const subscribeStart = Date.now();
    try {
      console.log("🔌 [EVENT LISTENER] Attempting to subscribe to LMSR events...");
      console.log(
        `   Event type: ${this.packageId}::lmsr_market::ResolutionRequested`
      );

      // Subscribe to ResolutionRequested events from LMSR contract
      console.log("   📡 Creating subscription...");
      const subscriptionPromise = this.client.subscribeEvent({
        filter: {
          MoveEventType: `${this.packageId}::lmsr_market::ResolutionRequested`,
        },
        onMessage: (event) => {
          console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
          console.log("📨 [EVENT LISTENER] Received LMSR event:");
          console.log(`   Event ID: ${event.id.eventSeq}`);
          console.log(`   Transaction: ${event.id.txDigest}`);
          console.log(`   Timestamp: ${event.timestampMs}`);
          this.handleResolutionRequested(event);
        },
      });

      console.log("⏳ [EVENT LISTENER] Waiting for subscription to establish...");
      const waitStart = Date.now();
      this.unsubscribe = await subscriptionPromise;
      const waitTime = Date.now() - waitStart;
      const totalTime = Date.now() - subscribeStart;
      
      console.log(`   ✅ Subscription established in ${waitTime}ms`);
      console.log("📡 [EVENT LISTENER] Successfully subscribed to LMSR contract events");
      console.log(
        `   Listening for: ${this.packageId}::lmsr_market::ResolutionRequested`
      );
      console.log("   Subscription is active and waiting for events...");
      console.log(`   Total subscription time: ${totalTime}ms`);
    } catch (error) {
      const totalTime = Date.now() - subscribeStart;
      console.error("❌ [EVENT LISTENER] Error subscribing to LMSR events:");
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      this.isRunning = false;
      throw error;
    }
  }

  private handleResolutionRequested(event: SuiEvent) {
    const handleStart = Date.now();
    console.log("🎯 [EVENT LISTENER] Handling resolution requested event...");
    
    const parsedJson = event.parsedJson as Record<string, unknown>;
    const parsedEvent: ResolutionRequestedEvent = {
      marketId: parsedJson.market_id as string,
      claim: parsedJson.statement as string,
      evidenceCid: parsedJson.walrus_cid as string,
      requestTime: Date.now(), // Use current time as request time
    };

    console.log(`   Market ID: ${parsedEvent.marketId}`);
    console.log(`   Claim: ${parsedEvent.claim.substring(0, 100)}${parsedEvent.claim.length > 100 ? "..." : ""}`);
    console.log(`   Evidence CID: ${parsedEvent.evidenceCid}`);
    console.log(`   Request Time: ${new Date(parsedEvent.requestTime).toISOString()}`);
    
    console.log("   📤 Emitting 'resolutionRequested' event...");
    this.emit("resolutionRequested", parsedEvent);
    
    const handleTime = Date.now() - handleStart;
    console.log(`   ✅ Event handled and emitted in ${handleTime}ms`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  }
}
