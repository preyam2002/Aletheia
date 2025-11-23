import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import Market from "./models/Market";
import { CLOCK_OBJECT_ID, GAS_COIN_ID } from "./utils/constants";
import { fetchMarketFromMongo } from "./utils/marketData";
import {
  isMongoConnected,
  verifyMongoConnection,
  waitForMongoConnection,
} from "./utils/mongodb";
import { logger } from "./utils/logger";

export class AutoResolutionHandler {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private pollingIntervalMs: number;
  private timestampBufferMs: number; // Buffer to account for blockchain timestamp lag
  private isRunning: boolean = false;
  private pollTimeout: ReturnType<typeof setTimeout> | null = null;
  private pollCount: number = 0;

  constructor(
    client: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    pollingIntervalMs: number = 30000, // Default 30 seconds
    timestampBufferMs: number = 60000 // Default 60 seconds buffer for blockchain timestamp lag
  ) {
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
    this.timestampBufferMs = timestampBufferMs;
    logger.info(
      `🔧 AutoResolutionHandler initialized - polling every ${pollingIntervalMs}ms`
    );
    logger.verbose(
      `   📊 Timestamp buffer: ${timestampBufferMs}ms (accounts for blockchain lag)`
    );
  }

  /**
   * Query MongoDB for markets that need resolution
   * Replaces SuiClient event querying to avoid 50-market limit
   * Uses a timestamp buffer to account for blockchain timestamp lag
   */
  private async checkMarketsForResolution() {
    try {
      // Check MongoDB connection before querying
      if (!isMongoConnected()) {
        try {
          verifyMongoConnection();
        } catch (error) {
          logger.error("❌ MongoDB not connected:", error);
          return;
        }
      }

      const currentTime = Date.now();
      const currentDate = new Date(currentTime).toISOString();
      // Apply buffer to account for blockchain timestamp lag
      // Only query markets that have been past resolve_time for at least buffer duration
      const queryTime = currentTime - this.timestampBufferMs;
      const queryDate = new Date(queryTime).toISOString();

      this.pollCount++;
      logger.verbose(
        `\n📋 [Poll #${this.pollCount}] Checking for markets to auto-resolve at ${currentDate}`
      );
      logger.verbose(
        `   ⏰ Query time (with ${this.timestampBufferMs}ms buffer): ${queryDate}`
      );

      // Use Mongoose model to find markets
      // Only query markets that have been past resolve_time for at least buffer duration
      // This accounts for potential lag between local time and blockchain epoch_timestamp_ms()
      // Also exclude markets that already have a resolution requested (resolutionRequestedAt is set)
      // This prevents racing with the regular resolution flow
      const unreadyMarkets = await Market.find({
        isResolved: false,
        resolveTime: { $lte: queryTime },
        $or: [
          { resolutionRequestedAt: { $exists: false } },
          { resolutionRequestedAt: null },
        ],
      });

      if (unreadyMarkets.length === 0) {
        return;
      }

      logger.info(
        `📋 Found ${unreadyMarkets.length} market(s) needing auto-resolution`
      );

      for (const market of unreadyMarkets) {
        const resolveTime = market.resolveTime;
        const timePassed = currentTime - resolveTime;
        const secondsPassed = Math.floor(timePassed / 1000);
        logger.verbose(
          `   📦 ${market.marketId.slice(
            0,
            8
          )}... - "${market.statement.substring(
            0,
            50
          )}..." - ${secondsPassed}s past resolve time`
        );
      }

      for (const market of unreadyMarkets) {
        const marketId = market.marketId;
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
    }
  }

  /**
   * Call request_resolution on a market
   * Relies on chain state to handle duplicate requests
   */
  private async requestResolution(marketId: string) {
    try {
      // Fetch market data from MongoDB to get resolve_time
      // MongoDB resolveTime is already synced from blockchain, so we can trust it
      let resolveTime: number | null = null;

      try {
        const marketData = await fetchMarketFromMongo(marketId);
        resolveTime = marketData.resolveTime;

        if (resolveTime) {
          const localTime = Date.now();
          const timeUntilResolve = resolveTime - localTime;
          logger.verbose(
            `   → Market ${marketId.slice(0, 8)}... - Resolve time: ${new Date(
              resolveTime
            ).toISOString()}, Time until: ${
              timeUntilResolve > 0
                ? `${Math.ceil(timeUntilResolve / 1000)}s`
                : `${Math.floor(timeUntilResolve / 1000)}s ago`
            }`
          );
        }
      } catch (error) {
        logger.error(
          `   ❌ Error fetching market from MongoDB: ${
            error instanceof Error ? error.message : String(error)
          }`
        );
        // Continue anyway - the transaction will fail if market doesn't exist
      }

      // Retry logic to handle blockchain timestamp lag
      // The blockchain's epoch_timestamp_ms() can lag behind local time significantly
      // We use MongoDB resolveTime (synced from blockchain) and add buffer
      let retries = 0;
      const maxRetries = 60; // Try for up to 5 minutes (60 * 5 seconds) to handle significant lag
      const retryDelay = 5000; // 5 seconds between retries

      while (retries < maxRetries) {
        // Check if resolve time has passed (with buffer for blockchain lag)
        const currentTime = Date.now();
        if (resolveTime !== null) {
          const timeUntilResolve = resolveTime - currentTime;
          const timeWithBuffer = timeUntilResolve - this.timestampBufferMs;

          // If resolve time hasn't passed yet (with buffer), wait
          if (timeWithBuffer > 0) {
            const waitTime = Math.min(timeWithBuffer + 1000, retryDelay);
            logger.verbose(
              `      ⏳ Waiting ${Math.ceil(
                waitTime / 1000
              )}s for resolve time (with ${
                this.timestampBufferMs
              }ms buffer) (attempt ${retries + 1}/${maxRetries})`
            );
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            retries++;
            continue;
          }
        }

        const tx = new Transaction();

        // Set gas budget to prevent "could not automatically determine a budget" errors
        // This is especially important when the transaction might fail during dry-run
        tx.setGasBudget(50_000_000); // 0.05 SUI - sufficient for a simple function call

        // Set explicit gas payment to avoid lock conflicts
        // Fetch fresh gas coin before each transaction attempt
        const gasCoin = await this.client.getObject({
          id: GAS_COIN_ID,
        });
        if (gasCoin.data) {
          tx.setGasPayment([
            {
              objectId: GAS_COIN_ID,
              version: gasCoin.data.version,
              digest: gasCoin.data.digest,
            },
          ]);
          logger.verbose(
            `💰 Using gas coin ${GAS_COIN_ID.slice(0, 8)}... (version: ${
              gasCoin.data.version
            })`
          );
        }

        tx.moveCall({
          target: `${this.packageId}::lmsr_market::request_resolution`,
          arguments: [
            tx.object(marketId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
          ],
        });

        logger.verbose(
          `      📤 Attempt ${retries + 1}: Requesting resolution...`
        );

        try {
          const startTime = Date.now();
          const result = await this.client.signAndExecuteTransaction({
            signer: this.keypair,
            transaction: tx,
          });
          const duration = Date.now() - startTime;

          logger.info(
            `✅ Market ${marketId.slice(0, 8)}... auto-resolved - ${
              result.digest
            } (${duration}ms)`
          );

          // Update MongoDB to mark resolution as requested
          // This prevents duplicate requests in the next poll cycle
          try {
            await Market.updateOne(
              { marketId },
              { $set: { resolutionRequestedAt: Date.now() } }
            );
          } catch {
            // Non-critical error, ignore
          }

          return; // Success!
        } catch (txError) {
          const errorMsg =
            txError instanceof Error ? txError.message : String(txError);
          logger.verbose(`      ❌ Tx failed: ${errorMsg.split("\n")[0]}`);

          // Check if it's an object version mismatch (gas coin, market, or other objects)
          const isVersionMismatch =
            errorMsg.includes("is not available for consumption") &&
            errorMsg.includes("current version");

          // Check if it's an object lock conflict
          const isObjectLocked =
            errorMsg.includes("already locked") ||
            errorMsg.includes("locked by a different transaction");

          // Retry for version mismatches or object locks
          if (isVersionMismatch || isObjectLocked) {
            const errorType = isObjectLocked
              ? "Object lock"
              : "Version mismatch";
            logger.verbose(
              `      ⚠️ ${errorType} detected, will fetch fresh objects on retry`
            );
            retries++;
            if (retries < maxRetries) {
              // Fetch fresh objects to get latest versions
              try {
                // Fetch fresh market object
                await this.client.getObject({
                  id: marketId,
                  options: { showContent: true },
                });
                logger.verbose(
                  `      🔄 Fetched fresh market object version for retry`
                );
              } catch {
                // Non-critical, continue with retry
              }
              try {
                // Fetch fresh gas coin
                await this.client.getObject({
                  id: GAS_COIN_ID,
                });
                logger.verbose(
                  `      🔄 Fetched fresh gas coin version for retry`
                );
              } catch {
                // Non-critical, continue with retry
              }
              // Longer delay for lock errors to allow the lock to clear
              const delay = isObjectLocked
                ? Math.max(retryDelay * 2, 10000)
                : retryDelay;
              logger.verbose(
                `      ⏳ Waiting ${delay}ms before retry ${retries}/${maxRetries} with fresh objects`
              );
              await new Promise((resolve) => setTimeout(resolve, delay));
              continue; // Will fetch fresh objects in next iteration
            } else {
              logger.warn(
                `      ⚠️  Market ${marketId.slice(
                  0,
                  8
                )}... failed after ${maxRetries} retries - ${errorType.toLowerCase()} conflicts`
              );
              return;
            }
          }

          // Check if it's the "not resolved yet" error (code 2) - timestamp sync issue
          if (errorMsg.includes("MoveAbort") && errorMsg.includes("2")) {
            retries++;
            if (retries < maxRetries) {
              // Log diagnostic info on first retry
              if (retries === 1) {
                logger.verbose(
                  `      ⏳ Market not yet resolvable by chain, retrying (up to ${maxRetries} attempts)...`
                );
              }
              logger.verbose(
                `      ⏳ Waiting ${retryDelay}ms before retry ${retries}/${maxRetries}`
              );
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              continue;
            } else {
              logger.warn(
                `      ⚠️  Market ${marketId.slice(
                  0,
                  8
                )}... failed after ${maxRetries} retries - blockchain timestamp may be lagging`
              );
              return;
            }
          }

          // Check if it's the "already resolved" error (abort code 3)
          if (
            errorMsg.includes("MoveAbort") &&
            (errorMsg.includes("3") ||
              errorMsg.includes("EMarketAlreadyResolved"))
          ) {
            // Update MongoDB to mark market as resolved
            try {
              await Market.updateOne(
                { marketId },
                { $set: { isResolved: true } }
              );
            } catch {
              // Non-critical
            }
            return;
          }

          // For any other error, log and give up
          logger.error(
            `      ❌ Unexpected error resolving market ${marketId.slice(
              0,
              8
            )}...: ${errorMsg.slice(0, 100)}`
          );
          throw txError;
        }
      }
    } catch (error) {
      logger.error(
        `      ❌ Error requesting resolution for market ${marketId.slice(
          0,
          8
        )}...`,
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Run the polling job
   */
  private async runPollingJob(): Promise<void> {
    if (!this.isRunning) {
      logger.verbose(
        "🛑 Auto-resolution handler is not running, exiting polling job"
      );
      return;
    }

    try {
      const startTime = Date.now();
      await this.checkMarketsForResolution();
      const duration = Date.now() - startTime;
      logger.verbose(`   ✓ Poll completed in ${duration}ms\n`);
    } catch (error) {
      logger.error(
        "❌ Error in auto-resolution polling job:",
        error instanceof Error ? error.message : error
      );
    }

    // Schedule next poll
    logger.verbose(`   ⏰ Next poll scheduled in ${this.pollingIntervalMs}ms`);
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

    try {
      logger.info(
        `🚀 Starting AutoResolutionHandler (polling every ${this.pollingIntervalMs}ms)`
      );
      this.isRunning = true;

      // Wait for MongoDB connection to be ready
      await waitForMongoConnection(30000);

      // Add initial delay to let event listeners process any pending resolutions first
      const initialDelay = 5000; // 5 seconds
      await new Promise((resolve) => setTimeout(resolve, initialDelay));

      this.runPollingJob();
    } catch (error) {
      logger.error(
        `[ERROR] Exception in start(): ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      logger.error(String(error));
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
