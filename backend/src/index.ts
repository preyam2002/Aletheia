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
import limitOrdersRouter from "./routes/limitOrders";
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
app.use(express.json());

// Routes
app.use("/api/markets", marketsRouter);
app.use("/api/users", usersRouter);
app.use("/api/comments", commentsRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/leaderboard", leaderboardRouter);
app.use("/api/ai", aiRouter);
app.use("/api/limit-orders", limitOrdersRouter);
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
console.log("\n🔧 [BACKEND] Initializing backend service...");
console.log(`   MongoDB URI: ${MONGODB_URI}`);
console.log(`   Sui RPC URL: ${SUI_RPC_URL}`);
console.log(`   Package ID: ${PACKAGE_ID || "NOT SET"}`);
console.log(`   Polling Interval: ${POLLING_INTERVAL_MS}ms`);
console.log(`   Port: ${PORT}`);

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    const connectTime = Date.now();
    console.log("✅ [BACKEND] MongoDB connected");
    console.log(`   Connection time: ${Date.now() - connectTime}ms`);

    // Start HTTP server with WebSocket support
    console.log("🚀 [BACKEND] Starting HTTP server...");
    httpServer.listen(PORT, () => {
      console.log(`✅ [BACKEND] Backend API server running on port ${PORT}`);
      console.log(`   Health check: http://localhost:${PORT}/health`);
      console.log(`   Markets API: http://localhost:${PORT}/api/markets`);
      console.log(`   WebSocket: ws://localhost:${PORT}`);
    });

    // Initialize WebSocket service
    console.log("🔌 [BACKEND] Initializing WebSocket service...");
    initializeWebSocketService(httpServer);

    // Start event indexer
    if (PACKAGE_ID) {
      console.log("📡 [BACKEND] Starting event indexer...");
      const suiClient = new SuiClient({ url: SUI_RPC_URL });
      indexer = new EventIndexer(suiClient, PACKAGE_ID, POLLING_INTERVAL_MS);
      indexer.start();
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
  console.log("\n🛑 [BACKEND] Shutting down gracefully...");
  if (indexer) {
    console.log("   Stopping event indexer...");
    indexer.stop();
  }
  console.log("   Closing MongoDB connection...");
  await mongoose.connection.close();
  console.log("✅ [BACKEND] Shutdown complete");
  process.exit(0);
});

export default app;
