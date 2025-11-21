import { SuiClient } from "@mysten/sui/client";
import Market from "./models/Market";
import Trade from "./models/Trade";
import ProbabilitySnapshot from "./models/ProbabilitySnapshot";
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const SUI_RPC_URL =
  process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/aletheia";

interface SuiObjectContent {
  fields: {
    close_time: string;
    resolve_time: string;
    walrus_cid: string;
    q_yes?: string;
    q_no?: string;
    creator?: string;
    statement?: string;
    liquidity_param?: string;
    max_loss?: string;
    is_resolved?: boolean;
  };
}

async function backfillEvents() {
  console.log("🔄 Starting event backfill...");
  console.log(`Package ID: ${PACKAGE_ID}`);
  console.log(`MongoDB: ${MONGODB_URI}`);

  // Connect to MongoDB
  await mongoose.connect(MONGODB_URI);
  console.log("✅ MongoDB connected");

  const client = new SuiClient({ url: SUI_RPC_URL });

  try {
    // Query MarketCreated events
    console.log("\n📡 Querying MarketCreated events...");
    const marketEvents = await client.queryEvents({
      query: {
        MoveEventType: `${PACKAGE_ID}::lmsr_market::MarketCreated`,
      },
      limit: 50,
    });

    console.log(`Found ${marketEvents.data.length} MarketCreated events`);

    for (const event of marketEvents.data) {
      const parsedEvent = event.parsedJson as {
        market_id: string;
        statement: string;
        outcomes: string[];
        outcome_count: number;
        liquidity_param: number;
        initial_funding: number;
      };

      console.log(`\n📝 Processing market: ${parsedEvent.market_id}`);

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });
      if (existingMarket) {
        console.log(`   ⏭️  Market already indexed, skipping`);
        continue;
      }

      // Fetch full market object
      const marketObject = await client.getObject({
        id: parsedEvent.market_id,
        options: { showContent: true },
      });

      let closeTime = 0;
      let resolveTime = 0;
      let walrusCid = "";

      if (marketObject.data && "content" in marketObject.data) {
        const content = marketObject.data.content as unknown as SuiObjectContent;
        const fields = content.fields;

        closeTime = parseInt(fields.close_time);
        resolveTime = parseInt(fields.resolve_time);
        walrusCid = fields.walrus_cid;
      }

      // Create market in DB
      const market = new Market({
        marketId: parsedEvent.market_id,
        statement: parsedEvent.statement,
        creator: event.sender,
        createdAt: parseInt(event.timestampMs || "0"),
        closeTime,
        resolveTime,
        walrusCid,
        liquidityParam: parsedEvent.liquidity_param,
        initialFunding: parsedEvent.initial_funding,
        outcomes: parsedEvent.outcomes,
        outcomeCount: parsedEvent.outcome_count,
        isResolved: false,
      });

      await market.save();

      // Create initial probability snapshot
      await new ProbabilitySnapshot({
        marketId: parsedEvent.market_id,
        timestamp: parseInt(event.timestampMs || "0"),
        probabilityYes: 5000,
        qYes: 0,
        qNo: 0,
      }).save();

      console.log(`   ✅ Market indexed`);
    }

    // Query SharesPurchased events
    console.log("\n📡 Querying SharesPurchased events...");
    const tradeEvents = await client.queryEvents({
      query: {
        MoveEventType: `${PACKAGE_ID}::lmsr_market::SharesPurchased`,
      },
      limit: 100,
    });

    console.log(`Found ${tradeEvents.data.length} SharesPurchased events`);

    for (const event of tradeEvents.data) {
      const parsedEvent = event.parsedJson as {
        market_id: string;
        buyer: string;
        outcome_index: number;
        quantity: number;
        cost: number;
        new_probability: number;
      };

      console.log(
        `\n💰 Processing trade: Outcome ${parsedEvent.outcome_index} x${parsedEvent.quantity}`
      );

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      if (existingTrade) {
        console.log(`   ⏭️  Trade already indexed, skipping`);
        continue;
      }

      // Create trade record
      await new Trade({
        marketId: parsedEvent.market_id,
        trader: parsedEvent.buyer,
        outcomeIndex: parsedEvent.outcome_index,
        side: parsedEvent.outcome_index === 0, // For backward compatibility
        quantity: parsedEvent.quantity,
        cost: parsedEvent.cost,
        timestamp: parseInt(event.timestampMs || "0"),
        txDigest: event.id.txDigest,
        probabilityAfter: parsedEvent.new_probability,
        isSell: false,
      }).save();

      // Fetch current market state for qYes and qNo
      const marketObject = await client.getObject({
        id: parsedEvent.market_id,
        options: { showContent: true },
      });

      if (marketObject.data && "content" in marketObject.data) {
        const content = marketObject.data.content as unknown as SuiObjectContent;
        const fields = content.fields;

        // Create probability snapshot
        await new ProbabilitySnapshot({
          marketId: parsedEvent.market_id,
          timestamp: parseInt(event.timestampMs || "0"),
          probabilityYes: parsedEvent.new_probability,
          qYes: parseInt(fields.q_yes || "0"),
          qNo: parseInt(fields.q_no || "0"),
        }).save();
      }

      console.log(`   ✅ Trade indexed`);
    }

    console.log("\n✅ Backfill complete!");
  } catch (error) {
    console.error("❌ Backfill failed:", error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log("👋 Disconnected from MongoDB");
  }
}

backfillEvents().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
