import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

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
   * Extract outcome value from market field
   * Handles multiple formats:
   * - Direct u64 value (string or number): "0", 0
   * - Option<u64> format { vec: [u64] } for Some(outcome_index)
   * - { vec: [] } for None
   */
  private extractOutcome(outcomeField: unknown): number | null {
    if (outcomeField === null || outcomeField === undefined) {
      return null;
    }

    // Handle direct u64 value (string or number)
    if (typeof outcomeField === "string" || typeof outcomeField === "number") {
      const value = typeof outcomeField === "string" ? parseInt(outcomeField, 10) : outcomeField;
      return isNaN(value) ? null : value;
    }

    // Handle Option<u64> format { vec: [u64] }
    if (typeof outcomeField === "object" && outcomeField !== null) {
      const obj = outcomeField as { vec?: (string | number)[] };
      if (obj.vec && Array.isArray(obj.vec) && obj.vec.length > 0) {
        const value = obj.vec[0];
        // Convert to number if it's a string (from BigInt serialization)
        return typeof value === "string" ? parseInt(value, 10) : value;
      }
    }

    return null;
  }

  /**
   * Find all participants in a market by querying SharesPurchased events
   */
  private async findMarketParticipants(marketId: string): Promise<Set<string>> {
    const participants = new Set<string>();

    try {
      const eventType = `${this.packageId}::lmsr_market::SharesPurchased`;
      let cursor: any = null;
      let hasNextPage = true;

      // Query all SharesPurchased events for this market
      while (hasNextPage) {
        const {
          data,
          nextCursor,
          hasNextPage: hasMore,
        } = await this.client.queryEvents({
          query: {
            MoveEventType: eventType,
          },
          cursor: cursor || undefined,
          limit: 50,
          order: "ascending",
        });

        for (const event of data) {
          const eventData = event.parsedJson as {
            market_id: string;
            buyer: string;
            outcome_index: number;
            quantity: number;
            cost: number;
            fee: number;
            new_probability: number;
            outcome_probabilities: number[];
          };

          // Only include participants from this market
          if (eventData.market_id === marketId) {
            participants.add(eventData.buyer);
          }
        }

        cursor = nextCursor;
        hasNextPage = hasMore || false;
      }

      return participants;
    } catch (error) {
      console.error("❌ Error finding market participants:", error instanceof Error ? error.message : error);
      return participants;
    }
  }

  /**
   * Check if a user has winning shares that need to be redeemed
   */
  private async hasWinningShares(
    marketId: string,
    user: string
  ): Promise<boolean> {
    try {
      const marketObject = await this.client.getObject({
        id: marketId,
        options: {
          showContent: true,
        },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        return false;
      }

      const content = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = content.fields;

      const isResolved = fields.is_resolved as boolean;
      if (!isResolved) {
        return false;
      }

      const outcomeIndex = this.extractOutcome(fields.winning_outcome);
      if (outcomeIndex === null) {
        return false;
      }

      console.log(`🔍 Checking user ${user} positions - winning outcome is ${outcomeIndex}`);

      // For binary markets: outcome 0 = YES, outcome 1 = NO
      // For multi-outcome: outcome index determines the winner
      // We'll check if user has shares in the winning outcome
      const tx = new Transaction();

      // Call view function to check if user has winning shares
      // The contract will handle the logic of determining winners
      tx.moveCall({
        target: `${this.packageId}::lmsr_market::get_user_winning_shares`,
        arguments: [tx.object(marketId), tx.pure.address(user)],
      });

      // For now, we'll just try to redeem and handle the error if they have no shares
      return true;
    } catch (error) {
      return false;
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
    } catch (error: any) {
      // Check if error is "not a winner" or "already redeemed"
      const errorMessage = error.message || String(error);
      if (
        errorMessage.includes("ENotWinner") ||
        errorMessage.includes("MoveAbort") ||
        errorMessage.includes("not a winner") ||
        errorMessage.includes("5") // ENotWinner error code
      ) {
        return false;
      }

      console.error(`❌ Error redeeming for user:`, errorMessage);
      return false;
    }
  }

  /**
   * Automatically distribute winnings to all participants after market resolution
   */
  async distributeWinnings(marketId: string): Promise<void> {
    let creator: string | undefined;
    let distributionError: Error | null = null;

    try {
      // Verify market is resolved
      const marketObject = await this.client.getObject({
        id: marketId,
        options: {
          showContent: true,
        },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        throw new Error(`Market ${marketId} not found`);
      }

      const content = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = content.fields;

      // Store creator for liquidity reclamation
      creator = fields.creator as string;

      const isResolved = fields.is_resolved as boolean;
      if (!isResolved) {
        throw new Error(`Market ${marketId} is not yet resolved`);
      }

      // Debug: log the winning_outcome field
      console.log(`📊 Market ${marketId} winning_outcome field:`, JSON.stringify(fields.winning_outcome, null, 2));
      console.log(`📊 All market fields:`, Object.keys(fields));

      const outcomeIndex = this.extractOutcome(fields.winning_outcome);
      if (outcomeIndex === null) {
        console.log(`❌ Debug: Failed to extract outcome from:`, fields.winning_outcome);
        throw new Error(
          `Market ${marketId} outcome is missing or invalid - market may not be resolved correctly`
        );
      }

      // Find all participants
      const participants = await this.findMarketParticipants(marketId);

      if (participants.size === 0) {
        console.log(`✅ No participants found in market ${marketId}`);
        return; // Liquidity reclamation will happen in finally block
      }

      console.log(`💰 Found ${participants.size} participants in market ${marketId}`);

      // Attempt to redeem for each participant
      let successCount = 0;
      for (const user of participants) {
        try {
          const success = await this.redeemForUser(marketId, user);
          if (success) {
            console.log(`✅ Successfully redeemed winnings for ${user}`);
            successCount++;
          } else {
            console.log(`ℹ️  No winnings to redeem for ${user} (not a winner or already redeemed)`);
          }
        } catch (error) {
          console.log(`ℹ️  Could not redeem for ${user}: ${error instanceof Error ? error.message : error}`);
        }
      }
      console.log(`✅ Distribution complete: ${successCount}/${participants.size} participants redeemed winnings`);
    } catch (error) {
      distributionError =
        error instanceof Error ? error : new Error(String(error));
      console.error("❌ Error in automatic distribution:", distributionError.message);
      // Don't re-throw - we'll continue to reclaim liquidity
    } finally {
      // Always reclaim liquidity, even if there were errors
      if (creator) {
        try {
          // Wait for prior transactions to finalize before reclaiming liquidity
          // This prevents "stale object version" errors
          await new Promise((resolve) => setTimeout(resolve, 2000));
          await this.reclaimLiquidity(marketId, creator);
        } catch (error) {
          // Silent fail
        }
      }
    }
  }

  /**
   * Reclaim remaining liquidity for the market creator
   */
  private async reclaimLiquidity(
    marketId: string,
    creator: string
  ): Promise<void> {
    try {
      // Fetch fresh market object to avoid stale object version issues
      const marketObject = await this.client.getObject({
        id: marketId,
        options: { showContent: true },
      });

      if (!marketObject.data) {
        return; // Market not found, nothing to reclaim
      }

      const tx = new Transaction();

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

      console.log(`✅ Liquidity reclaimed for creator ${creator}`);
    } catch (error: any) {
      // Check if error is because there's no remaining balance
      if (
        error.message?.includes("INSUFFICIENT_COIN_BALANCE") ||
        error.message?.includes("0 balance") ||
        error.message?.includes("is not available")
      ) {
        return;
      }

      console.error(`❌ Error reclaiming liquidity:`, error.message || error);
    }
  }
}
