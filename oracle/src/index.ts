import dotenv from "dotenv";

// Load environment variables FIRST, before any other imports that use them
dotenv.config();

// Polyfill WebSocket for Sui SDK subscribeEvent
import WebSocket from "ws";
global.WebSocket = WebSocket as any;

// Configure Mongoose buffer timeout BEFORE importing any models
// This ensures all models are registered with the correct timeout
import mongoose from "mongoose";
mongoose.set("bufferTimeoutMS", 30000);

import { SuiClient } from "@mysten/sui/client";
import { EventListener } from "./eventListener";
import { AIOracleService } from "./aiOracle";
import { ResolutionService } from "./resolution";
import { EarlyResolutionHandler } from "./earlyResolutionHandler";
import { AutoResolutionHandler } from "./autoResolutionHandler";
import { AutoDistributionService } from "./autoDistribution";
import { MarketResolvedHandler } from "./marketResolvedHandler";
import { OracleReputationService } from "./oracleReputationService";
import mongoDB from "./mongodb/index";
import { loadKeypairFromEnv } from "./utils/keypair";
import { getConfig } from "./utils/config";
import { logger } from "./utils/logger";

async function main() {
  const config = getConfig();
  const suiClient = new SuiClient({ url: config.suiRpcUrl });

  // Connect to MongoDB for cursor storage and Market queries
  try {
    await mongoDB.connect();

    // Verify connection is ready before proceeding
    if (!mongoDB.isConnected()) {
      throw new Error("MongoDB connection not ready after connect()");
    }

    logger.info("✅ MongoDB connection verified and ready");
  } catch (error) {
    logger.error("❌ Failed to connect to MongoDB:", error);
    logger.error("   Please ensure:");
    logger.error("   1. MongoDB is running (check with: mongosh)");
    logger.error("   2. MONGODB_URI is set correctly in .env");
    logger.error("   3. Network connectivity to MongoDB server");
    if (error instanceof Error) {
      logger.error(`   Error: ${error.message}`);
    }
    process.exit(1);
  }

  // Load oracle keypair
  let keypair;
  try {
    keypair = loadKeypairFromEnv();
  } catch {
    logger.error("❌ ORACLE_PRIVATE_KEY not set");
    process.exit(1);
  }

  const eventListener = new EventListener(suiClient, config.packageId);
  const aiOracle = new AIOracleService(suiClient);
  const resolutionService = new ResolutionService(suiClient);
  const autoDistribution = new AutoDistributionService(
    suiClient,
    keypair,
    config.packageId
  );

  // Initialize oracle reputation service
  const oracleReputationService = new OracleReputationService(
    suiClient,
    keypair,
    config.packageId,
    config.oracleRegistryId || "",
    config.backendUrl
  );

  // Initialize early resolution handler
  const earlyResolutionHandler = new EarlyResolutionHandler(
    suiClient,
    keypair,
    config.packageId,
    config.oracleCapId,
    autoDistribution,
    config.pollingIntervalMs,
    config.backendUrl,
    oracleReputationService // Pass reputation service for tracking
  );

  // Initialize auto-resolution handler (checks for markets past resolve_time)
  const autoResolutionHandler = new AutoResolutionHandler(
    suiClient,
    keypair,
    config.packageId,
    config.autoResolutionIntervalMs,
    config.timestampBufferMs
  );

  // Initialize market resolved handler (triggers automatic redemption and liquidity reclamation)
  const marketResolvedHandler = new MarketResolvedHandler(
    suiClient,
    autoDistribution,
    config.packageId,
    config.marketResolvedPollingIntervalMs
  );

  eventListener.on("resolutionRequested", async (event) => {
    const resolutionStartTime = Date.now();
    try {
      // Market data will be fetched by AI oracle from MongoDB if needed

      // For LMSR markets, use AI oracle to verify claims
      const verdict = await aiOracle.verifyClaimWithEvidence(
        event.claim,
        event.evidenceCid,
        event.marketId // Pass market ID to fetch outcome options
      );

      const responseTime = Date.now() - resolutionStartTime;

      // Submit resolution to chain
      const txDigest = await resolutionService.submitResolution(
        event.marketId,
        verdict.winningOutcomeIndex,
        verdict.confidence
      );

      logger.info(
        `✅ Market resolved: Outcome ${verdict.winningOutcomeIndex} (${(
          verdict.confidence * 100
        ).toFixed(1)}%) - ${txDigest}`
      );

      // Record resolution on-chain in OracleRegistry (if configured)
      if (config.oracleReputationId) {
        try {
          await oracleReputationService.recordResolutionOnChain(
            config.oracleReputationId,
            event.marketId,
            true,
            verdict.confidence,
            responseTime
          );
        } catch {
          // Silent fail - non-critical
        }
      }

      // Update backend metrics
      if (config.oracleId) {
        try {
          await oracleReputationService.updateBackendMetrics(
            config.oracleId,
            true,
            responseTime,
            0
          );
        } catch {
          // Silent fail - non-critical
        }
      }

      // Trigger automatic distribution of winnings
      await autoDistribution.distributeWinnings(event.marketId);
    } catch (error) {
      logger.error(
        "❌ Error resolving market:",
        error instanceof Error ? error.message : error
      );
    }
  });

  eventListener.start().catch((error) => {
    logger.error("❌ Failed to start event listener:", error);
  });

  earlyResolutionHandler.start().catch((error) => {
    logger.error("❌ Failed to start early resolution handler:", error);
  });

  autoResolutionHandler.start().catch((error) => {
    logger.error("❌ Failed to start auto-resolution handler:", error);
  });

  marketResolvedHandler.start().catch((error) => {
    logger.error("❌ Failed to start market resolved handler:", error);
  });

  // Give subscriptions a moment to establish
  await new Promise((resolve) => setTimeout(resolve, 2000));

  logger.info("✅ Oracle service running");

  // Keep the process alive
  // The subscription should keep the event loop alive, but we add a keep-alive
  // interval as a safeguard in case the subscription doesn't establish properly
  const keepAliveInterval = setInterval(() => {
    // This keeps the event loop alive
  }, 1000 * 60 * 5); // Every 5 minutes

  // Handle graceful shutdown
  const shutdown = async () => {
    clearInterval(keepAliveInterval);
    await eventListener.stop();
    await earlyResolutionHandler.stop();
    await autoResolutionHandler.stop();
    await marketResolvedHandler.stop();
    await mongoDB.disconnect();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // Handle unhandled promise rejections
  process.on("unhandledRejection", (reason, promise) => {
    logger.error("❌ Unhandled Rejection at:", promise);
    logger.error("   Reason:", reason);
    // Don't exit - log and continue
  });

  // Handle uncaught exceptions
  process.on("uncaughtException", (error) => {
    logger.error("❌ Uncaught Exception:", error);
    logger.error("   Message:", error.message);
    logger.error("   Stack:", error.stack);
    // Don't exit - log and continue
  });

  // Keep process alive - wait indefinitely
  // The subscription and interval will keep the event loop running
  await new Promise<void>((_resolve, _reject) => {
    // Never call resolve or reject - this keeps the promise pending forever
    // The subscription WebSocket connection should also keep it alive
  });
}

main().catch((error) => {
  logger.error("❌ Fatal error:", error);
  if (error instanceof Error) {
    logger.error("   Message:", error.message);
    logger.error("   Stack:", error.stack);
  }
  process.exit(1);
});
