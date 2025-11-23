import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { loadKeypairFromEnv } from "./utils/keypair";
import { CLOCK_OBJECT_ID, GAS_COIN_ID } from "./utils/constants";
import { getConfig } from "./utils/config";
import { logger } from "./utils/logger";

export class ResolutionService {
  private client: SuiClient;
  private keypair: Ed25519Keypair;

  constructor(client: SuiClient) {
    this.client = client;
    this.keypair = loadKeypairFromEnv();
  }

  async submitResolution(
    marketId: string,
    winningOutcomeIndex: number,
    _confidence: number
  ): Promise<string> {
    // Validate outcome index
    if (winningOutcomeIndex < 0) {
      throw new Error(`Invalid winning outcome index: ${winningOutcomeIndex}`);
    }

    const winningOutcome = winningOutcomeIndex;

    const config = getConfig();
    if (!config.oracleCapId) {
      logger.error("❌ ORACLE_CAP_ID not set");
      throw new Error("ORACLE_CAP_ID not set");
    }

    // Retry logic for gas coin version mismatches
    const maxRetries = 3;
    const retryDelay = 1000; // 1 second
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // Get the gas coin object to get its current version (fresh on each retry)
        const gasCoinId = GAS_COIN_ID;
        const gasCoin = await this.client.getObject({
          id: gasCoinId,
        });

        if (gasCoin.data) {
          logger.verbose(
            `💰 Using gas coin ${gasCoinId.slice(0, 8)}... (version: ${
              gasCoin.data.version
            }, digest: ${gasCoin.data.digest.slice(0, 8)}...)`
          );
        } else {
          logger.warn(
            `⚠️ Gas coin ${gasCoinId.slice(0, 8)}... not found or not available`
          );
        }

        const tx = new Transaction();

        // Set gas budget to prevent "could not automatically determine a budget" errors
        // This is especially important when the transaction might fail during dry-run
        // (e.g., if market is already resolved)
        tx.setGasBudget(50_000_000); // 0.05 SUI - sufficient for a simple function call

        // Explicitly set gas payment to avoid lock conflicts
        if (gasCoin.data) {
          tx.setGasPayment([
            {
              objectId: gasCoinId,
              version: gasCoin.data.version,
              digest: gasCoin.data.digest,
            },
          ]);
          logger.verbose(
            `✅ Gas payment set to coin ${gasCoinId.slice(
              0,
              8
            )}... for market ${marketId.slice(0, 8)}...`
          );
        }

        // Use LMSR market resolution with winning_outcome index
        tx.moveCall({
          target: `${config.packageId}::lmsr_market::resolve_market`,
          arguments: [
            tx.object(marketId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
            tx.pure.u64(winningOutcome),
            tx.object(config.oracleCapId),
          ],
        });

        const result = await this.client.signAndExecuteTransaction({
          signer: this.keypair,
          transaction: tx,
        });

        return result.digest;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        lastError = error instanceof Error ? error : new Error(String(error));

        // Check if error is due to market already being resolved (abort code 3)
        if (
          errorMessage.includes("MoveAbort") &&
          (errorMessage.includes("3") ||
            errorMessage.includes("EMarketAlreadyResolved"))
        ) {
          logger.verbose(
            `⏭️  Market ${marketId.slice(
              0,
              8
            )}... is already resolved. Skipping.`
          );
          throw new Error("Market already resolved");
        }

        // Check if it's a gas coin version mismatch - retry with fresh coin
        if (
          errorMessage.includes("is not available for consumption") &&
          errorMessage.includes("current version") &&
          attempt < maxRetries
        ) {
          logger.verbose(
            `⚠️ Gas coin version outdated (attempt ${attempt + 1}/${
              maxRetries + 1
            }), fetching fresh coin and retrying...`
          );
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
          continue;
        }

        // Re-throw other errors or if max retries exceeded
        throw lastError;
      }
    }

    throw lastError || new Error("Failed to submit resolution");
  }
}
