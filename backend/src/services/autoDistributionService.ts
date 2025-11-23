import { SuiClient } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import Trade from '../models/Trade';
import Market from '../models/Market';

export class AutoDistributionService {
  private suiClient: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;

  constructor(suiClient: SuiClient, keypair: Ed25519Keypair, packageId: string) {
    this.suiClient = suiClient;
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
      const traders = await Trade.distinct('trader', { marketId });

      for (const trader of traders) {
        participants.add(trader);
      }

      return participants;
    } catch (error) {
      console.error('❌ [AutoDistribution] Error finding market participants:', error);
      return participants;
    }
  }

  /**
   * Redeem shares for a specific user
   */
  private async redeemForUser(marketId: string, user: string): Promise<boolean> {
    try {
      const tx = new Transaction();

      // Call redeem_for_user on behalf of the user
      tx.moveCall({
        target: `${this.packageId}::lmsr_market::redeem_for_user`,
        arguments: [tx.object(marketId), tx.pure.address(user)],
      });

      const result = await this.suiClient.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
        options: {
          showEffects: true,
        },
      });

      // Check if transaction was successful
      const status = result.effects?.status?.status;
      return status === 'success';
    } catch (error: unknown) {
      // Check if error is "not a winner" or "already redeemed"
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('ENotWinner') ||
        errorMessage.includes('MoveAbort') ||
        errorMessage.includes('not a winner')
      ) {
        return false;
      }

      console.error(`❌ [AutoDistribution] Error redeeming for user ${user}:`, errorMessage);
      return false;
    }
  }

  /**
   * Reclaim remaining liquidity for the market creator
   */
  private async reclaimLiquidity(marketId: string, creator: string): Promise<void> {
    try {
      const tx = new Transaction();

      tx.moveCall({
        target: `${this.packageId}::lmsr_market::reclaim_liquidity`,
        arguments: [tx.object(marketId)],
      });

      await this.suiClient.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
        options: {
          showEffects: true,
        },
      });

      console.log(`✅ [AutoDistribution] Liquidity reclaimed for creator ${creator}`);
    } catch (error: unknown) {
      // Check if error is because there's no remaining balance
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('INSUFFICIENT_COIN_BALANCE') ||
        errorMessage.includes('0 balance') ||
        errorMessage.includes('is not available')
      ) {
        console.log(`ℹ️  [AutoDistribution] No remaining liquidity to reclaim for ${marketId}`);
        return;
      }

      console.error(`❌ [AutoDistribution] Error reclaiming liquidity:`, errorMessage);
    }
  }

  /**
   * Automatically distribute winnings to all participants after market resolution
   */
  async distributeWinnings(marketId: string): Promise<void> {
    console.log(`💰 [AutoDistribution] Starting distribution for market ${marketId}`);

    try {
      // Fetch market data
      const market = await Market.findOne({ marketId });
      
      if (!market) {
        throw new Error(`Market ${marketId} not found in database`);
      }

      if (!market.isResolved) {
        throw new Error(`Market ${marketId} is not yet resolved`);
      }

      const creator = market.creator;

      // Find all participants
      const participants = await this.findMarketParticipants(marketId);

      if (participants.size === 0) {
        console.log(`✅ [AutoDistribution] No participants found in market ${marketId}`);
        // Still reclaim liquidity for creator
        if (creator) {
          await this.reclaimLiquidity(marketId, creator);
        }
        return;
      }

      console.log(`💰 [AutoDistribution] Found ${participants.size} participants in market ${marketId}`);

      // Attempt to redeem for each participant
      let successCount = 0;
      for (const user of participants) {
        try {
          const success = await this.redeemForUser(marketId, user);
          if (success) {
            console.log(`✅ [AutoDistribution] Successfully redeemed winnings for ${user}`);
            successCount++;
          } else {
            console.log(`ℹ️  [AutoDistribution] No winnings to redeem for ${user} (not a winner or already redeemed)`);
          }

          // Small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 500));
        } catch (error) {
          console.error(`❌ [AutoDistribution] Could not redeem for ${user}:`, error);
        }
      }

      console.log(
        `✅ [AutoDistribution] Distribution complete: ${successCount}/${participants.size} participants redeemed winnings`
      );

      // Reclaim remaining liquidity for creator
      if (creator) {
        // Wait a bit for all redemptions to finalize
        await new Promise(resolve => setTimeout(resolve, 2000));
        await this.reclaimLiquidity(marketId, creator);
      } else {
        console.warn(`⚠️  [AutoDistribution] Creator not found for market ${marketId}, skipping liquidity reclamation`);
      }
    } catch (error) {
      console.error(
        `❌ [AutoDistribution] Error in automatic distribution for ${marketId}:`,
        error instanceof Error ? error.message : String(error)
      );
      throw error;
    }
  }
}

// Singleton instance
let autoDistributionService: AutoDistributionService | null = null;

export function initializeAutoDistributionService(
  suiClient: SuiClient,
  keypair: Ed25519Keypair,
  packageId: string
): AutoDistributionService {
  autoDistributionService = new AutoDistributionService(suiClient, keypair, packageId);
  console.log('✅ [AutoDistribution] Service initialized');
  return autoDistributionService;
}

export function getAutoDistributionService(): AutoDistributionService | null {
  return autoDistributionService;
}
