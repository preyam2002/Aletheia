import dotenv from "dotenv";

// Load environment variables FIRST, before any other imports that use them
dotenv.config();

// Configure Mongoose buffer timeout BEFORE importing any models
// This ensures all models are registered with the correct timeout
import mongoose from "mongoose";
mongoose.set("bufferTimeoutMS", 30000);

import { SuiClient } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { EventListener } from "./eventListener";
import { AIOracleService } from "./aiOracle";
import { ResolutionService } from "./resolution";
import { EarlyResolutionHandler } from "./earlyResolutionHandler";
import { AutoResolutionHandler } from "./autoResolutionHandler";
import { AutoDistributionService } from "./autoDistribution";
import { MarketResolvedHandler } from "./marketResolvedHandler";
import { OracleReputationService } from "./oracleReputationService";
import mongoDB from "./mongodb/index";

const SUI_RPC_URL =
  process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";

async function main() {
  // Validate environment variables
  if (!PACKAGE_ID) {
    console.error("❌ Error: PACKAGE_ID is not set in environment variables");
    process.exit(1);
  }

  const suiClient = new SuiClient({ url: SUI_RPC_URL });

  // Connect to MongoDB for cursor storage and Market queries
  try {
    await mongoDB.connect();
    
    // Verify connection is ready before proceeding
    if (!mongoDB.isConnected()) {
      throw new Error("MongoDB connection not ready after connect()");
    }
    
    console.log("✅ MongoDB connection verified and ready");
  } catch (error) {
    console.error("❌ Failed to connect to MongoDB:", error);
    console.error(
      "   Please ensure:"
    );
    console.error("   1. MongoDB is running (check with: mongosh)");
    console.error("   2. MONGODB_URI is set correctly in .env");
    console.error("   3. Network connectivity to MongoDB server");
    if (error instanceof Error) {
      console.error(`   Error: ${error.message}`);
    }
    process.exit(1);
  }

  // Load oracle keypair
  const privateKey = process.env.ORACLE_PRIVATE_KEY;
  if (!privateKey) {
    console.error("❌ ORACLE_PRIVATE_KEY not set");
    process.exit(1);
  }

  let keypair: Ed25519Keypair;
  if (privateKey.startsWith("suiprivkey")) {
    keypair = Ed25519Keypair.fromSecretKey(privateKey);
  } else {
    keypair = Ed25519Keypair.fromSecretKey(Buffer.from(privateKey, "hex"));
  }

  const eventListener = new EventListener(suiClient, PACKAGE_ID);
  const aiOracle = new AIOracleService(suiClient);
  const resolutionService = new ResolutionService(suiClient);
  const autoDistribution = new AutoDistributionService(
    suiClient,
    keypair,
    PACKAGE_ID
  );

  // Initialize oracle reputation service
  const oracleReputationService = new OracleReputationService(
    suiClient,
    keypair,
    PACKAGE_ID,
    process.env.ORACLE_REGISTRY_ID || "",
    BACKEND_URL
  );

  // Initialize early resolution handler
  const POLLING_INTERVAL_MS = parseInt(
    process.env.POLLING_INTERVAL_MS || "5000"
  );
  const earlyResolutionHandler = new EarlyResolutionHandler(
    suiClient,
    keypair,
    PACKAGE_ID,
    process.env.ORACLE_CAP_ID || "",
    autoDistribution,
    POLLING_INTERVAL_MS,
    BACKEND_URL,
    oracleReputationService // Pass reputation service for tracking
  );

  // Initialize auto-resolution handler (checks for markets past resolve_time)
  const AUTO_RESOLUTION_INTERVAL_MS = parseInt(
    process.env.AUTO_RESOLUTION_INTERVAL_MS || "30000" // Default 30 seconds
  );
  const TIMESTAMP_BUFFER_MS = parseInt(
    process.env.TIMESTAMP_BUFFER_MS || "60000" // Default 60 seconds buffer for blockchain timestamp lag
  );
  const autoResolutionHandler = new AutoResolutionHandler(
    suiClient,
    keypair,
    PACKAGE_ID,
    AUTO_RESOLUTION_INTERVAL_MS,
    TIMESTAMP_BUFFER_MS
  );

  // Initialize market resolved handler (triggers automatic redemption and liquidity reclamation)
  const MARKET_RESOLVED_POLLING_INTERVAL_MS = parseInt(
    process.env.MARKET_RESOLVED_POLLING_INTERVAL_MS || "10000" // Default 10 seconds
  );
  const marketResolvedHandler = new MarketResolvedHandler(
    suiClient,
    autoDistribution,
    PACKAGE_ID,
    MARKET_RESOLVED_POLLING_INTERVAL_MS
  );

  eventListener.on("resolutionRequested", async (event) => {
    const resolutionStartTime = Date.now();
    try {
      // Fetch market object from LMSR contract
      const marketObject = await suiClient.getObject({
        id: event.marketId,
        options: {
          showContent: true,
        },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        throw new Error("LMSR Market object not found");
      }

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

      console.log(
        `✅ Market resolved: Outcome ${verdict.winningOutcomeIndex} (${(
          verdict.confidence * 100
        ).toFixed(1)}%) - ${txDigest}`
      );

      // Record resolution on-chain in OracleRegistry (if configured)
      if (process.env.ORACLE_REPUTATION_ID) {
        try {
          await oracleReputationService.recordResolutionOnChain(
            process.env.ORACLE_REPUTATION_ID,
            event.marketId,
            true,
            verdict.confidence,
            responseTime
          );
        } catch (reputationError) {
          // Silent fail - non-critical
        }
      }

      // Update backend metrics
      const oracleId = process.env.ORACLE_ID;
      if (oracleId) {
        try {
          await oracleReputationService.updateBackendMetrics(
            oracleId,
            true,
            responseTime,
            0
          );
        } catch (backendError) {
          // Silent fail - non-critical
        }
      }

      // Trigger automatic distribution of winnings
      await autoDistribution.distributeWinnings(event.marketId);
    } catch (error) {
      console.error("❌ Error resolving market:", error instanceof Error ? error.message : error);
    }
  });

  eventListener.start().catch((error) => {
    console.error("❌ Failed to start event listener:", error);
  });

  earlyResolutionHandler.start().catch((error) => {
    console.error("❌ Failed to start early resolution handler:", error);
  });

  autoResolutionHandler.start().catch((error) => {
    console.error("❌ Failed to start auto-resolution handler:", error);
  });

  marketResolvedHandler.start().catch((error) => {
    console.error("❌ Failed to start market resolved handler:", error);
  });

  // Give subscriptions a moment to establish
  await new Promise((resolve) => setTimeout(resolve, 2000));

  console.log("✅ Oracle service running");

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
    console.error("❌ Unhandled Rejection at:", promise);
    console.error("   Reason:", reason);
    // Don't exit - log and continue
  });

  // Handle uncaught exceptions
  process.on("uncaughtException", (error) => {
    console.error("❌ Uncaught Exception:", error);
    console.error("   Message:", error.message);
    console.error("   Stack:", error.stack);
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
  console.error("❌ Fatal error:", error);
  if (error instanceof Error) {
    console.error("   Message:", error.message);
    console.error("   Stack:", error.stack);
  }
  process.exit(1);
});
