import Market from '../models/Market';
import { getNautilusOracleService } from '../routes/nautilusOracle';

const POLLING_INTERVAL_MS = 30 * 1000; // 30 seconds

export class AutoResolutionService {
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning = false;

  start() {
    if (this.isRunning) return;
    
    console.log('🚀 [AutoResolution] Starting polling service...');
    this.isRunning = true;
    
    // Initial check
    this.checkExpiredMarkets();
    
    // Start polling loop
    this.intervalId = setInterval(() => {
      this.checkExpiredMarkets();
    }, POLLING_INTERVAL_MS);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    console.log('🛑 [AutoResolution] Service stopped');
  }

  private async checkExpiredMarkets() {
    try {
      const now = Date.now();
      
      // Find markets that:
      // 1. Are NOT resolved
      // 2. Have passed their resolution time
      // 3. Have NOT had resolution requested yet (to avoid duplicates)
      // 4. Are Nautilus-enabled (optional check, but good for safety if we only auto-resolve Nautilus markets)
      //    For now, we assume all markets in this DB are relevant, or we check nautilusEnabled flag.
      const expiredMarkets = await Market.find({
        isResolved: false,
        resolveTime: { $lte: now },
        $or: [
          { resolutionRequestedAt: { $exists: false } },
          { resolutionRequestedAt: null }
        ]
      });

      if (expiredMarkets.length === 0) {
        return;
      }

      console.log(`📋 [AutoResolution] Found ${expiredMarkets.length} expired markets pending resolution`);

      for (const market of expiredMarkets) {
        await this.processMarket(market);
      }
    } catch (error) {
      console.error('❌ [AutoResolution] Error checking markets:', error);
    }
  }

  private async processMarket(market: any) {
    const marketId = market.marketId;
    console.log(`⚡ [AutoResolution] Triggering resolution for market ${marketId}`);

    try {
      // 1. Mark as requested IMMEDIATELY to prevent other pollers/threads from picking it up
      //    (though Node is single-threaded, async operations can overlap)
      await Market.updateOne(
        { _id: market._id },
        { $set: { resolutionRequestedAt: Date.now() } }
      );

      // 2. Check which oracle type to use
      const oracleType = (process.env.ORACLE_TYPE || 'backend').toLowerCase();
      
      if (oracleType === 'nautilus') {
        // Trigger Nautilus resolution
        const nautilusService = getNautilusOracleService();
        if (!nautilusService) {
          console.error('❌ [AutoResolution] NautilusOracleService not initialized!');
          return;
        }

        // Run in background, don't block the loop
        nautilusService.resolveAndSubmit(marketId, market.statement, market.walrusCid, market.outcomes)
          .then((result) => {
            console.log(`✅ [AutoResolution] Successfully triggered resolution for ${marketId}. Tx: ${result.txDigest} (${result.responseTime}ms)`);
          })
          .catch(async (err) => {
            console.error(`❌ [AutoResolution] Failed to resolve market ${marketId}:`, err);
            // Optional: Reset resolutionRequestedAt so it can be retried later?
            // Or keep it set and rely on manual intervention / separate retry logic.
            // For now, let's reset it after a delay or just log it.
            // Resetting it immediately might cause a loop of failures.
          });
      } else {
        console.log(`ℹ️  [AutoResolution] Using backend oracle (ORACLE_TYPE=${oracleType}). Auto-resolution will be handled by standalone oracle service.`);
      }

    } catch (error) {
      console.error(`❌ [AutoResolution] Error processing market ${marketId}:`, error);
    }
  }
}

export const autoResolutionService = new AutoResolutionService();
