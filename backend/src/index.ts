import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import { createServer } from "http";
import { SuiClient } from "@mysten/sui/client";
import marketsRouter from "./routes/markets";
import usersRouter from "./routes/users";
import commentsRouter from "./routes/comments";
import analyticsRouter from "./routes/analytics";
import leaderboardRouter from "./routes/leaderboard";
import aiRouter from "./routes/ai";
import sealedMarketsRouter from "./routes/sealedMarkets";
import oraclesRouter from "./routes/oracles";
import oracleResolutionsRouter from "./routes/oracleResolutions";
import adminMetricsRouter from "./routes/adminMetrics";
import rewardsRouter from "./routes/rewards";
import portfolioRouter from "./routes/portfolio";
import priceHistoryRouter from "./routes/priceHistory";
import socialRouter from "./routes/social";
import referralsRouter from "./routes/referrals";
import resolutionsRouter from "./routes/resolutions";
import marketplaceRouter from "./routes/marketplace";
import earlyResolutionsRouter from "./routes/earlyResolutions";
import { EventIndexer } from "./services/EventIndexer";
import { initializeWebSocketService } from "./services/WebSocketService";
import { CursorClient } from "./services/cursorClient";
import { autoResolutionService } from "./services/autoResolutionService";

dotenv.config();

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 4001;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/aletheia";
const SUI_RPC_URL =
  process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const POLLING_INTERVAL_MS = parseInt(process.env.POLLING_INTERVAL_MS || "5000");

// Middleware
app.use(cors());
app.use(
  express.json({
    strict: true,
  })
);

// Routes
app.use("/api/markets", marketsRouter);
app.use("/api/users", usersRouter);
app.use("/api/comments", commentsRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/leaderboard", leaderboardRouter);
app.use("/api/ai", aiRouter);
app.use("/api/sealed-markets", sealedMarketsRouter);
app.use("/api/oracles", oraclesRouter);
app.use("/api/oracle-resolutions", oracleResolutionsRouter);
app.use("/api/admin-metrics", adminMetricsRouter);
app.use("/api/rewards", rewardsRouter);
app.use("/api/portfolio", portfolioRouter);
app.use("/api/price-history", priceHistoryRouter);
app.use("/api/social", socialRouter);
app.use("/api/referrals", referralsRouter);
app.use("/api/resolutions", resolutionsRouter);
app.use("/api/marketplace", marketplaceRouter);
app.use("/api/early-resolutions", earlyResolutionsRouter);

// Error handling middleware for JSON parsing errors
// This must be placed after routes but before the general error handler
app.use(
  (
    err: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    // Handle JSON parsing errors
    if (
      err instanceof SyntaxError ||
      (err.status === 400 && err.type === "entity.parse.failed")
    ) {
      console.error("JSON parsing error:", err.message);
      return res.status(400).json({
        error: "Invalid JSON",
        message:
          "The request body contains invalid JSON. Please check your request format.",
      });
    }

    // Handle other errors
    if (err) {
      console.error("Unhandled error:", err);
      const statusCode = err.statusCode || err.status || 500;
      return res.status(statusCode).json({
        error: err.message || "Internal server error",
        message:
          process.env.NODE_ENV === "development"
            ? err.message
            : "An unexpected error occurred",
      });
    }

    next();
  }
);

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: Date.now() });
});

// Indexer status endpoint
app.get("/api/indexer/status", async (req, res) => {
  try {
    if (!indexer) {
      return res.json({
        status: "not_initialized",
        message: "Indexer not initialized (PACKAGE_ID may not be set)",
        timestamp: Date.now(),
      });
    }

    const indexerStatus = indexer.getStatus();

    // Get cursor information from database
    const cursorClient = new CursorClient();
    const eventCursors: Record<string, any> = {};

    for (const eventType of indexerStatus.eventTypes) {
      const cursor = await cursorClient.getLatestCursor(eventType);
      eventCursors[eventType] = cursor
        ? {
            eventSeq: cursor.eventSeq,
            txDigest: cursor.txDigest,
          }
        : null;
    }

    res.json({
      status: indexerStatus.isRunning ? "running" : "stopped",
      indexer: indexerStatus,
      cursors: eventCursors,
      timestamp: Date.now(),
    });
  } catch (error) {
    res.status(500).json({
      status: "error",
      error: error instanceof Error ? error.message : String(error),
      timestamp: Date.now(),
    });
  }
});

// Store indexer instance for graceful shutdown
let indexer: EventIndexer | null = null;

// MongoDB connection
mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("✅ [BACKEND] MongoDB connected");

    // Start HTTP server with WebSocket support
    httpServer.listen(PORT, () => {
      console.log(`✅ [BACKEND] Server running on port ${PORT}`);
    });

    // Initialize WebSocket service
    initializeWebSocketService(httpServer);

    // Start event indexer and oracle services
    if (PACKAGE_ID) {
      const suiClient = new SuiClient({ url: SUI_RPC_URL });

      // Check which oracle type to use
      const oracleType = (process.env.ORACLE_TYPE || "backend").toLowerCase();

      if (oracleType === "nautilus") {
        // Initialize Nautilus oracle services (if private key is set)
        const oraclePrivateKey = process.env.ORACLE_PRIVATE_KEY;
        if (oraclePrivateKey) {
          try {
            const { Ed25519Keypair } = require("@mysten/sui/keypairs/ed25519");
            const {
              initializeNautilusOracle,
            } = require("./routes/nautilusOracle");

            // Load keypair from private key (supports both hex and suiprivkey formats)
            let keypair;
            if (oraclePrivateKey.startsWith("suiprivkey")) {
              // Sui private key format (base64)
              keypair = Ed25519Keypair.fromSecretKey(oraclePrivateKey);
            } else {
              // Hex format (with or without 0x prefix)
              const privateKeyBytes = Buffer.from(
                oraclePrivateKey.replace(/^0x/, ""),
                "hex"
              );
              keypair = Ed25519Keypair.fromSecretKey(privateKeyBytes);
            }

            // Initialize Nautilus oracle, distribution, and reputation services
            const initialized = initializeNautilusOracle(suiClient, keypair);
            if (initialized) {
              console.log("✅ [BACKEND] Nautilus oracle services initialized");
            } else {
              console.warn(
                "⚠️  [BACKEND] Nautilus oracle initialization failed (check config)"
              );
            }
          } catch (error) {
            console.error(
              "❌ [BACKEND] Failed to initialize Nautilus oracle services:",
              error
            );
          }
        } else {
          console.warn(
            "⚠️  [BACKEND] ORACLE_PRIVATE_KEY not set, Nautilus oracle services will not start"
          );
        }
      } else {
        console.log(
          `ℹ️  [BACKEND] Using backend oracle (ORACLE_TYPE=${oracleType}). Nautilus oracle will not be initialized.`
        );
        console.log(
          "   Start the standalone oracle service separately to handle market resolutions."
        );
      }

      // Start event indexer
      indexer = new EventIndexer(suiClient, PACKAGE_ID, POLLING_INTERVAL_MS);
      indexer.start();
      autoResolutionService.start();
    } else {
      console.warn(
        "⚠️  [BACKEND] PACKAGE_ID not set, event indexer will not start"
      );
    }
  })
  .catch((error) => {
    console.error("❌ [BACKEND] MongoDB connection error:");
    if (error instanceof Error) {
      console.error(`   Error message: ${error.message}`);
      console.error(`   Error stack: ${error.stack}`);
    } else {
      console.error(`   Error: ${JSON.stringify(error)}`);
    }
    process.exit(1);
  });

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 [BACKEND] Shutting down...");
  if (indexer) {
    indexer.stop();
  }
  autoResolutionService.stop();
  await mongoose.connection.close();
  console.log("✅ [BACKEND] Shutdown complete");
  process.exit(0);
});

export default app;
