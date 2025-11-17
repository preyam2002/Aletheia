import dotenv from "dotenv";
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

dotenv.config();

const SUI_RPC_URL =
  process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";

async function main() {
  console.log("🔮 Starting Aletheia Oracle Service...");
  console.log("");

  // Validate environment variables
  if (!PACKAGE_ID) {
    console.error("❌ Error: PACKAGE_ID is not set in environment variables");
    console.error("   Please set PACKAGE_ID in oracle/.env file");
    console.error(
      "   Example: PACKAGE_ID=0xda63488f893c08a4029071dffdc131e7c9293ef2adbb46abdabef213aea2ecc2"
    );
    process.exit(1);
  }

  console.log("📋 Configuration:");
  console.log(
    `   Network: ${SUI_RPC_URL.includes("testnet") ? "Testnet" : "Mainnet"}`
  );
  console.log(`   Package ID: ${PACKAGE_ID}`);
  console.log("");

  const suiClient = new SuiClient({ url: SUI_RPC_URL });

  // Connect to MongoDB for cursor storage
  try {
    await mongoDB.connect();
  } catch (error) {
    console.error("❌ Failed to connect to MongoDB:", error);
    console.error(
      "   Cursor storage will not work. Please set MONGODB_URI in .env"
    );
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
    BACKEND_URL
  );

  // Initialize auto-resolution handler (checks for markets past resolve_time)
  const AUTO_RESOLUTION_INTERVAL_MS = parseInt(
    process.env.AUTO_RESOLUTION_INTERVAL_MS || "30000" // Default 30 seconds
  );
  const autoResolutionHandler = new AutoResolutionHandler(
    suiClient,
    keypair,
    PACKAGE_ID,
    AUTO_RESOLUTION_INTERVAL_MS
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
        event.evidenceCid
      );

      await resolutionService.submitResolution(
        event.marketId,
        verdict.outcome,
        verdict.confidence
      );

      console.log(
        `✅ LMSR Market resolved: ${verdict.outcome ? "YES" : "NO"} (${(
          verdict.confidence * 100
        ).toFixed(1)}% confidence)`
      );

      // Trigger automatic distribution of winnings
      console.log("\n💰 Starting automatic distribution...");
      await autoDistribution.distributeWinnings(event.marketId);
    } catch (error) {
      console.error("❌ Error resolving LMSR market:", error);
    }
  });

  console.log("⏳ Starting event listener...");
  eventListener.start().catch((error) => {
    console.error("❌ Failed to start event listener:", error);
  });

  console.log("⏳ Starting early resolution handler...");
  earlyResolutionHandler.start().catch((error) => {
    console.error("❌ Failed to start early resolution handler:", error);
  });

  console.log("⏳ Starting auto-resolution handler...");
  autoResolutionHandler.start().catch((error) => {
    console.error("❌ Failed to start auto-resolution handler:", error);
  });

  console.log("⏳ Starting market resolved handler...");
  marketResolvedHandler.start().catch((error) => {
    console.error("❌ Failed to start market resolved handler:", error);
  });

  // Give subscriptions a moment to establish
  await new Promise((resolve) => setTimeout(resolve, 2000));

  console.log("✨ Oracle service is running and listening for events...\n");

  // Keep the process alive
  // The subscription should keep the event loop alive, but we add a keep-alive
  // interval as a safeguard in case the subscription doesn't establish properly
  const keepAliveInterval = setInterval(() => {
    // This keeps the event loop alive
  }, 1000 * 60 * 5); // Every 5 minutes

  // Handle graceful shutdown
  const shutdown = async () => {
    console.log("\n🛑 Shutting down oracle service...");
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
