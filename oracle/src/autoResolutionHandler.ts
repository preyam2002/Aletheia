import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import mongoDB from "./mongodb/index";

export class AutoResolutionHandler {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private pollTimeout: NodeJS.Timeout | null = null;
  private pollCount: number = 0;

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
    console.log(`🔧 AutoResolutionHandler initialized - polling every ${pollingIntervalMs}ms`);
  }

  /**
   * Query MongoDB for markets that need resolution
   * Replaces SuiClient event querying to avoid 50-market limit
   */
  private async checkMarketsForResolution() {
    try {
      const currentTime = Date.now();
      const currentDate = new Date(currentTime).toISOString();

      console.log(`\n📋 [Poll #${++this.pollCount}] Checking for markets to auto-resolve at ${currentDate}`);

      // Query MongoDB for unresolved markets past their resolve_time
      // Uses indexed fields for efficient filtering
      console.log(`[DEBUG] Getting Aletheia DB...`);
      const alethaiaDB = mongoDB.getAlethaiaDB();

      if (!alethaiaDB) {
        console.warn("⚠️  MongoDB Aletheia DB not available, skipping check");
        return;
      }

      // List available collections for debugging
      const collections = await alethaiaDB.listCollections().toArray();
      console.log(`[DEBUG] Collections in database: ${collections.length > 0 ? collections.map((c: any) => c.name).join(', ') : '(NONE)'}`);

      const marketsCollection = alethaiaDB.collection("markets");

      // Count total documents to verify query
      const totalCount = await marketsCollection.countDocuments({});
      console.log(`[DEBUG] Total documents in markets collection: ${totalCount}`);

      console.log(`   📊 Querying markets where: isResolved=false AND resolveTime <= ${currentTime}`);
      console.log(`[DEBUG] About to execute find query...`);
      console.log(`[DEBUG] Query: { isResolved: false, resolveTime: { $lte: ${currentTime} } }`);

      const cursor = marketsCollection.find({
        isResolved: false,
        resolveTime: { $lte: currentTime },
      });

      console.log(`[DEBUG] Cursor created, converting to array...`);
      const unreadyMarkets = await cursor.toArray();

      console.log(`[DEBUG] Query executed, got ${unreadyMarkets.length} results`);
      if (unreadyMarkets.length > 0) {
        console.log(`[DEBUG] Sample market: ${JSON.stringify(unreadyMarkets[0], null, 2).slice(0, 200)}`);
      }
      console.log(`   📌 Query returned ${unreadyMarkets.length} market(s) needing resolution`);

      if (unreadyMarkets.length === 0) {
        console.log(`   ✓ No markets ready for auto-resolution`);
        return;
      }

      // Log details of each market
      for (const market of unreadyMarkets) {
        const marketId = (market as any).marketId;
        const statement = (market as any).statement;
        const resolveTime = (market as any).resolveTime;
        const resolveDate = new Date(resolveTime).toISOString();
        const timePassed = currentTime - resolveTime;
        const secondsPassed = Math.floor(timePassed / 1000);

        console.log(`   📦 Market: ${marketId.slice(0, 8)}...`);
        console.log(`      Statement: "${statement}"`);
        console.log(`      Resolve time: ${resolveDate} (${secondsPassed}s ago)`);
      }

      console.log(`   🚀 Attempting resolution for ${unreadyMarkets.length} market(s)...`);

      for (const market of unreadyMarkets) {
        const marketId = (market as any).marketId;
        await this.requestResolution(marketId);
      }
    } catch (error) {
      console.error(
        "❌ Error checking markets for resolution:",
        error instanceof Error ? error.message : error
      );
      if (error instanceof Error) {
        console.error("[STACK]", error.stack);
      }
      console.error("[FULL ERROR]", JSON.stringify(error, null, 2));
    }
  }

  /**
   * Call request_resolution on a market
   * Relies on chain state to handle duplicate requests
   */
  private async requestResolution(marketId: string) {
    try {
      console.log(`\n      → Requesting resolution for market ${marketId.slice(0, 8)}...`);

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

        console.log(`      📤 Attempt ${retries + 1}: Sending tx to ${this.packageId}::lmsr_market::request_resolution`);

        try {
          const startTime = Date.now();
          const result = await this.client.signAndExecuteTransaction({
            signer: this.keypair,
            transaction: tx,
          });
          const duration = Date.now() - startTime;

          console.log(`      ✅ SUCCESS! Market ${marketId.slice(0, 8)}... resolved`);
          console.log(`         Digest: ${result.digest}`);
          console.log(`         Time: ${duration}ms`);
          return; // Success!
        } catch (txError) {
          const errorMsg = txError instanceof Error ? txError.message : String(txError);
          console.log(`      ❌ Tx failed: ${errorMsg.split('\n')[0]}`);

          // Check if it's the "not resolved yet" error (code 2) - timestamp sync issue
          if (errorMsg.includes("MoveAbort") && errorMsg.includes("2")) {
            retries++;
            if (retries < maxRetries) {
              console.log(
                `      ⏳ Market not yet resolvable by chain (MoveAbort 2), waiting ${retryDelay}ms before retry ${retries}/${maxRetries}`
              );
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              continue;
            } else {
              console.warn(
                `      ⚠️  Market failed max retries (${maxRetries}) - blockchain timestamp may be lagging`
              );
              return;
            }
          }

          // Check if it's the "already resolved" error (abort code 3)
          if (
            errorMsg.includes("MoveAbort") &&
            (errorMsg.includes("3") || errorMsg.includes("EMarketAlreadyResolved"))
          ) {
            console.log(`      ℹ️  Market already resolved (MoveAbort 3), skipping`);
            return;
          }

          // For any other error, log and give up
          console.log(`      ⚠️  Unexpected error, aborting retries: ${errorMsg.slice(0, 100)}`);
          throw txError;
        }
      }
    } catch (error) {
      console.error(
        `      ❌ Error requesting resolution for market ${marketId.slice(0, 8)}...`,
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Run the polling job
   */
  private async runPollingJob(): Promise<void> {
    if (!this.isRunning) {
      console.log("🛑 Auto-resolution handler is not running, exiting polling job");
      return;
    }

    try {
      const startTime = Date.now();
      await this.checkMarketsForResolution();
      const duration = Date.now() - startTime;
      console.log(`   ✓ Poll completed in ${duration}ms\n`);
    } catch (error) {
      console.error(
        "❌ Error in auto-resolution polling job:",
        error instanceof Error ? error.message : error
      );
    }

    // Schedule next poll
    console.log(`   ⏰ Next poll scheduled in ${this.pollingIntervalMs}ms`);
    this.pollTimeout = global.setTimeout(() => {
      this.runPollingJob();
    }, this.pollingIntervalMs);
  }

  /**
   * Start the auto-resolution handler
   */
  async start() {
    console.log(`[DEBUG] start() called, isRunning=${this.isRunning}`);

    if (this.isRunning) {
      console.log("⚠️  Auto-resolution handler already running");
      return;
    }

    try {
      console.log(`\n🚀 Starting AutoResolutionHandler with ${this.pollingIntervalMs}ms polling interval`);
      this.isRunning = true;

      // Test MongoDB connection
      const alethaiaDB = mongoDB.getAlethaiaDB();
      console.log(`[DEBUG] MongoDB DB object: ${alethaiaDB ? 'OK' : 'NULL'}`);

      console.log(`[DEBUG] About to call runPollingJob()`);
      this.runPollingJob();
      console.log(`[DEBUG] runPollingJob() has been called`);
    } catch (error) {
      console.error(`[ERROR] Exception in start(): ${error instanceof Error ? error.message : error}`);
      console.error(error);
      throw error;
    }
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
