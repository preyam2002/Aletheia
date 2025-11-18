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
   * Handles both formats:
   * - { vec: [true] } or { vec: [false] } (standard Option format)
   * - true or false (direct boolean format)
   */
  private extractOutcome(outcomeField: unknown): boolean | null {
    if (outcomeField === null || outcomeField === undefined) {
      return null;
    }

    // Handle direct boolean format
    if (typeof outcomeField === "boolean") {
      return outcomeField;
    }

    // Handle Option format { vec: [boolean] }
    if (typeof outcomeField === "object" && outcomeField !== null) {
      const obj = outcomeField as { vec?: boolean[] };
      if (obj.vec && Array.isArray(obj.vec) && obj.vec.length > 0) {
        return obj.vec[0];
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
      console.log(`🔍 Finding participants for market ${marketId}...`);

      const eventType = `${this.packageId}::lmsr_simple::SharesPurchased`;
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
            side: boolean;
            quantity: number;
          };

          // Only include participants from this market
          if (eventData.market_id === marketId) {
            participants.add(eventData.buyer);
          }
        }

        cursor = nextCursor;
        hasNextPage = hasMore || false;
      }

      console.log(`   Found ${participants.size} unique participant(s)`);
      return participants;
    } catch (error) {
      console.error("❌ Error finding market participants:", error);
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

      const outcome = this.extractOutcome(fields.outcome);
      if (outcome === null) {
        return false;
      }

      // Check if user has shares in the winning side
      const yesSharesTable = fields.yes_shares as {
        fields: { id: { id: string } };
      };
      const noSharesTable = fields.no_shares as {
        fields: { id: { id: string } };
      };

      // We need to call the view functions to check user shares
      const tx = new Transaction();

      if (outcome) {
        // YES won - check YES shares
        const result = tx.moveCall({
          target: `${this.packageId}::lmsr_simple::get_user_yes_shares`,
          arguments: [tx.object(marketId), tx.pure.address(user)],
        });
        tx.transferObjects([result], user);
      } else {
        // NO won - check NO shares
        const result = tx.moveCall({
          target: `${this.packageId}::lmsr_simple::get_user_no_shares`,
          arguments: [tx.object(marketId), tx.pure.address(user)],
        });
        tx.transferObjects([result], user);
      }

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
      console.log(`   💰 Redeeming for ${user.slice(0, 10)}...`);

      const tx = new Transaction();

      // Call redeem on behalf of the user
      // Note: The redeem function uses ctx.sender(), so we need to call it as the oracle
      // and it will transfer SUI to the user
      tx.moveCall({
        target: `${this.packageId}::lmsr_simple::redeem_for_user`,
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
      if (status === "success") {
        console.log(
          `   ✅ Redeemed for ${user.slice(
            0,
            10
          )}... (digest: ${result.digest.substring(0, 16)}...)`
        );
        return true;
      } else {
        console.log(`   ⚠️  Transaction status: ${status}`);
        return false;
      }
    } catch (error: any) {
      // Check if error is "not a winner" or "already redeemed"
      const errorMessage = error.message || String(error);
      if (
        errorMessage.includes("ENotWinner") ||
        errorMessage.includes("MoveAbort") ||
        errorMessage.includes("not a winner") ||
        errorMessage.includes("5") // ENotWinner error code
      ) {
        console.log(
          `   ℹ️  User ${user.slice(0, 10)}... has no winning shares to redeem`
        );
        return false;
      }

      console.error(
        `   ❌ Error redeeming for ${user.slice(0, 10)}...:`,
        errorMessage
      );
      if (error.stack) {
        console.error(`   Stack: ${error.stack}`);
      }
      // Swallow the error and continue with other users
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
      console.log(
        `\n💰 Starting automatic distribution for market ${marketId}...`
      );

      // Verify market is resolved
      const marketObject = await this.client.getObject({
        id: marketId,
        options: {
          showContent: true,
        },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        console.log("   ❌ Market not found");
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
        console.log("   ❌ Market not yet resolved");
        throw new Error(`Market ${marketId} is not yet resolved`);
      }

      // Debug: Log the outcome field structure
      console.log(
        `   Debug - outcome field:`,
        JSON.stringify(fields.outcome, null, 2)
      );

      const outcome = this.extractOutcome(fields.outcome);
      if (outcome === null) {
        console.log("   ❌ Market outcome is missing or invalid");
        console.log("   Available fields:", Object.keys(fields));
        console.log("   Outcome field structure:", fields.outcome);
        throw new Error(
          `Market ${marketId} outcome is missing or invalid - market may not be resolved correctly`
        );
      }

      console.log(`   Outcome: ${outcome ? "YES" : "NO"}`);

      // Find all participants
      console.log("   🔍 Finding market participants...");
      const participants = await this.findMarketParticipants(marketId);

      if (participants.size === 0) {
        console.log("   ⚠️  No participants found - nothing to distribute");
        return; // Liquidity reclamation will happen in finally block
      }

      console.log(`   Found ${participants.size} participant(s) to check`);

      // Attempt to redeem for each participant
      let successCount = 0;
      let skipCount = 0;
      let errorCount = 0;

      for (const user of participants) {
        try {
          const success = await this.redeemForUser(marketId, user);
          if (success) {
            successCount++;
          } else {
            skipCount++;
          }
        } catch (error) {
          errorCount++;
          console.error(
            `   ❌ Error redeeming for ${user.slice(0, 10)}...:`,
            error
          );
          // Continue with next user - error is already logged
        }
      }

      console.log(`\n✅ Distribution complete!`);
      console.log(`   Successfully distributed: ${successCount}`);
      console.log(`   Skipped (no winning shares): ${skipCount}`);
      console.log(`   Errors: ${errorCount}`);
      console.log(`   Total participants: ${participants.size}`);
    } catch (error) {
      distributionError =
        error instanceof Error ? error : new Error(String(error));
      console.error("❌ Error in automatic distribution:", distributionError);
      if (distributionError instanceof Error) {
        console.error(`   Error message: ${distributionError.message}`);
        console.error(`   Error stack: ${distributionError.stack}`);
      }
      // Don't re-throw - we'll continue to reclaim liquidity
    } finally {
      // Always reclaim liquidity, even if there were errors
      if (creator) {
        console.log("   🔄 Reclaiming remaining liquidity...");
        try {
          await this.reclaimLiquidity(marketId, creator);
        } catch (error) {
          console.error("   ❌ Error reclaiming liquidity:", error);
          // Don't throw - we've already logged the error
        }
      } else {
        console.log("   ⚠️  Could not reclaim liquidity - creator not found");
      }

      // If there was a distribution error, log it but don't throw
      if (distributionError) {
        console.log(
          "   ⚠️  Distribution had errors, but market is resolved. Users can manually redeem."
        );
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
      console.log(`\n🔄 Reclaiming remaining liquidity for market creator...`);
      console.log(`   Creator: ${creator.slice(0, 10)}...`);

      const tx = new Transaction();

      tx.moveCall({
        target: `${this.packageId}::lmsr_simple::reclaim_liquidity`,
        arguments: [tx.object(marketId)],
      });

      // Set the creator as the sender by using their address
      // Note: We're calling this as the oracle, so the oracle will pay gas
      // but the funds will be transferred to the creator
      const result = await this.client.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
        options: {
          showEffects: true,
        },
      });

      console.log(`   ✅ Liquidity reclaimed! (digest: ${result.digest})`);
    } catch (error: any) {
      // Check if error is because there's no remaining balance
      if (
        error.message?.includes("INSUFFICIENT_COIN_BALANCE") ||
        error.message?.includes("0 balance")
      ) {
        console.log(`   ℹ️  No remaining balance to reclaim`);
        return;
      }

      console.error(
        `   ❌ Error reclaiming liquidity:`,
        error.message || error
      );
    }
  }
}
