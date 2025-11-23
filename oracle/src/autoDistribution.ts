import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import {
  fetchMarketFromMongo,
  isMarketResolved,
  extractWinningOutcome,
  fetchMarketFromBlockchain,
  MarketData,
} from "./utils/marketData";
import Trade from "./models/Trade";
import { logger } from "./utils/logger";
import { GAS_COIN_ID } from "./utils/constants";

export class AutoDistributionService {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;

  constructor(client: SuiClient, keypair: Ed25519Keypair, packageId: string) {
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
  }

  /**
   * Find all participants in a market by querying Trade model from MongoDB
   */
  private async findMarketParticipants(marketId: string): Promise<Set<string>> {
    const participants = new Set<string>();

    try {
      // Query MongoDB Trade model for all unique traders in this market
      const traders = await Trade.distinct("trader", { marketId });

      for (const trader of traders) {
        participants.add(trader);
      }

      return participants;
    } catch (error) {
      logger.error(
        "❌ Error finding market participants from MongoDB:",
        error instanceof Error ? error.message : error
      );
      return participants;
    }
  }

  /**
   * Redeem shares for a specific user
   */
  private async redeemForUser(
    marketId: string,
    user: string
  ): Promise<boolean> {
    try {
      const tx = new Transaction();

      // Set explicit gas payment to avoid lock conflicts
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
      }

      // Call redeem on behalf of the user
      // Note: The redeem function uses ctx.sender(), so we need to call it as the oracle
      // and it will transfer SUI to the user
      tx.moveCall({
        target: `${this.packageId}::lmsr_market::redeem_for_user`,
        arguments: [tx.object(marketId), tx.pure.address(user)],
      });

      const result = await this.client.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
        options: {
          showEffects: true,
        },
      });

      // Check if transaction was successful
      const status = result.effects?.status?.status;
      return status === "success";
    } catch (error: unknown) {
      // Check if error is "not a winner" or "already redeemed"
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes("ENotWinner") ||
        errorMessage.includes("MoveAbort") ||
        errorMessage.includes("not a winner") ||
        errorMessage.includes("5") // ENotWinner error code
      ) {
        return false;
      }

      logger.error(`❌ Error redeeming for user:`, errorMessage);
      return false;
    }
  }

  /**
   * Automatically distribute winnings to all participants after market resolution
   */
  async distributeWinnings(marketId: string): Promise<void> {
    let creator: string | undefined;
    let distributionSucceeded = false;

    try {
      // Retry logic to wait for MongoDB to sync after resolution
      let marketData: MarketData | null = null;
      let retries = 0;
      const maxRetries = 10; // Try for up to 10 seconds
      const retryDelay = 1000; // 1 second between retries

      while (retries < maxRetries) {
        try {
          marketData = await fetchMarketFromMongo(marketId);

          if (isMarketResolved(marketData)) {
            break; // Market is resolved, proceed
          }
        } catch {
          logger.verbose(
            `   ⏳ Market not found in MongoDB yet (attempt ${
              retries + 1
            }/${maxRetries})`
          );
        }

        if (retries < maxRetries - 1) {
          logger.verbose(
            `   ⏳ Waiting for MongoDB to sync market resolution state (attempt ${
              retries + 1
            }/${maxRetries})...`
          );
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
        }
        retries++;
      }

      // If MongoDB still doesn't show it as resolved, try fetching from blockchain
      if (!marketData || !isMarketResolved(marketData)) {
        logger.verbose(
          `   ⚠️  MongoDB not synced yet, fetching from blockchain directly...`
        );
        try {
          const blockchainData = await fetchMarketFromBlockchain(
            this.client,
            marketId
          );

          // Use extractWinningOutcome which handles MarketFields directly
          const winningOutcome = extractWinningOutcome(blockchainData);

          // Convert to MarketData format
          marketData = {
            marketId,
            statement: (blockchainData.fields.statement as string) || "",
            creator: (blockchainData.fields.creator as string) || "",
            createdAt: 0,
            closeTime: 0,
            resolveTime: 0,
            walrusCid: (blockchainData.fields.walrus_cid as string) || "",
            liquidityParam: Number(blockchainData.fields.liquidity_param || 0),
            isResolved: (blockchainData.fields.is_resolved as boolean) ?? false,
            winningOutcomeIndex: winningOutcome ?? undefined,
          };
        } catch {
          throw new Error(
            `Market ${marketId} is not yet resolved (checked MongoDB and blockchain)`
          );
        }
      }

      if (!marketData) {
        throw new Error(`Market ${marketId} not found`);
      }

      // Store creator for liquidity reclamation
      creator = marketData.creator;

      if (!creator) {
        logger.warn(`⚠️  Creator field is undefined for market ${marketId}`);
      }

      if (!isMarketResolved(marketData)) {
        throw new Error(`Market ${marketId} is not yet resolved`);
      }

      const outcomeIndex = extractWinningOutcome(marketData);
      if (outcomeIndex === null) {
        logger.verbose(`❌ Debug: Failed to extract outcome from market data`);
        throw new Error(
          `Market ${marketId} outcome is missing or invalid - market may not be resolved correctly`
        );
      }

      // Find all participants
      const participants = await this.findMarketParticipants(marketId);

      if (participants.size === 0) {
        logger.info(`✅ No participants found in market ${marketId}`);
        // No participants means distribution succeeded (nothing to distribute)
        distributionSucceeded = true;
        return;
      }

      logger.info(
        `💰 Found ${participants.size} participants in market ${marketId}`
      );

      // Attempt to redeem for each participant
      let successCount = 0;
      for (const user of participants) {
        try {
          const success = await this.redeemForUser(marketId, user);
          if (success) {
            logger.info(`✅ Successfully redeemed winnings for ${user}`);
            successCount++;
          } else {
            logger.verbose(
              `ℹ️  No winnings to redeem for ${user} (not a winner or already redeemed)`
            );
          }
        } catch (error) {
          logger.verbose(
            `ℹ️  Could not redeem for ${user}: ${
              error instanceof Error ? error.message : error
            }`
          );
        }
      }
      logger.info(
        `✅ Distribution complete: ${successCount}/${participants.size} participants redeemed winnings`
      );

      // Mark distribution as succeeded
      distributionSucceeded = true;
    } catch (error) {
      logger.error(
        "❌ Error in automatic distribution:",
        error instanceof Error ? error.message : String(error)
      );
      // Distribution failed - do not reclaim liquidity
      throw error; // Re-throw to prevent liquidity reclamation
    } finally {
      // Only reclaim liquidity if distribution succeeded
      if (distributionSucceeded && creator) {
        try {
          // Wait for prior transactions to finalize before reclaiming liquidity
          // This prevents "stale object version" errors
          await new Promise((resolve) => setTimeout(resolve, 2000));
          await this.reclaimLiquidity(marketId, creator);
        } catch (error) {
          logger.error(
            `❌ Error in finally block while reclaiming liquidity:`,
            error instanceof Error ? error.message : String(error)
          );
        }
      } else if (!distributionSucceeded) {
        logger.warn(
          `⚠️  Skipping liquidity reclamation for market ${marketId}: distribution failed`
        );
      } else if (!creator) {
        logger.warn(
          `⚠️  Skipping liquidity reclamation for market ${marketId}: creator not found`
        );
      }
    }
  }

  /**
   * Reclaim remaining liquidity for the market creator
   */
  private async reclaimLiquidity(
    marketId: string,
    _creator: string
  ): Promise<void> {
    try {
      // Verify market exists in MongoDB before reclaiming
      await fetchMarketFromMongo(marketId);

      const tx = new Transaction();

      // Set explicit gas payment to avoid lock conflicts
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
      }

      tx.moveCall({
        target: `${this.packageId}::lmsr_market::reclaim_liquidity`,
        arguments: [tx.object(marketId)],
      });

      // Set the creator as the sender by using their address
      // Note: We're calling this as the oracle, so the oracle will pay gas
      // but the funds will be transferred to the creator
      await this.client.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
        options: {
          showEffects: true,
        },
      });

      logger.info(`✅ Liquidity reclaimed for creator ${_creator}`);
    } catch (error: unknown) {
      // Check if error is because there's no remaining balance
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes("INSUFFICIENT_COIN_BALANCE") ||
        errorMessage.includes("0 balance") ||
        errorMessage.includes("is not available")
      ) {
        return;
      }

      logger.error(`❌ Error reclaiming liquidity:`, errorMessage);
    }
  }
}
