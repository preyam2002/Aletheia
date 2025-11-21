import { SuiEvent, SuiClient } from "@mysten/sui/client";
import Market from "../models/Market";
import Trade from "../models/Trade";
import ProbabilitySnapshot from "../models/ProbabilitySnapshot";
import Comment from "../models/Comment";
import { Position } from "../models/Position";
import { getWebSocketService } from "./WebSocketService";
import { getMarketCategory } from "../lib/walrus";
import { updateMarketStats, updateUserStatsOnTrade } from "./analyticsService";

interface MarketCreatedEvent {
  market_id: string;
  statement: string;
  outcomes: string[];
  outcome_count: number;
  liquidity_param: number;
  initial_funding: number;
}

interface SharesPurchasedEvent {
  market_id: string;
  buyer: string;
  outcome_index: number;
  quantity: number;
  cost: number;
  fee: number;
  new_probability: number;
}

interface SharesSoldEvent {
  market_id: string;
  seller: string;
  outcome_index: number;
  quantity: number;
  refund: number;
  fee: number;
  new_probability: number;
}

interface MarketResolvedEvent {
  market_id: string;
  winning_outcome: number;
  winning_outcome_name: string;
  final_probability: number;
}

interface SuiObjectContent {
  fields: {
    close_time: string;
    resolve_time: string;
    walrus_cid: string;
    outcomes?: { fields: string[] } | string[];
    outcome_count?: string;
    outcome_shares?: Record<string, string> | unknown; // VecMap<u64, u64>
  };
}

export async function handleMarketCreatedEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} MarketCreated event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const handlerStart = Date.now();
    console.log(
      `\n[${i + 1}/${events.length}] Processing MarketCreated event...`
    );
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);
    console.log(`   Timestamp: ${event.timestampMs}`);

    try {
      const parsedEvent = event.parsedJson as MarketCreatedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Statement: ${parsedEvent.statement.substring(0, 100)}${
          parsedEvent.statement.length > 100 ? "..." : ""
        }`
      );
      console.log(`   Outcomes: ${parsedEvent.outcomes.join(", ")}`);
      console.log(`   Outcome Count: ${parsedEvent.outcome_count}`);
      console.log(`   Liquidity Param: ${parsedEvent.liquidity_param}`);
      console.log(`   Initial Funding: ${parsedEvent.initial_funding}`);

      // Check if market already exists
      console.log("   🔍 Checking if market already exists...");
      const checkStart = Date.now();
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });
      const checkTime = Date.now() - checkStart;
      console.log(`   ✅ Check completed in ${checkTime}ms`);

      if (existingMarket) {
        console.log(`   ⏭️  Market already indexed: ${parsedEvent.market_id}`);
        continue;
      }

      console.log("   📝 Creating market record...");
      const market = new Market({
        marketId: parsedEvent.market_id,
        statement: parsedEvent.statement,
        creator: event.sender || "",
        createdAt: parseInt(event.timestampMs || "0"),
        closeTime: 0, // Will be fetched from market object
        resolveTime: 0, // Will be fetched from market object
        walrusCid: "",
        liquidityParam: parsedEvent.liquidity_param,
        initialFunding: parsedEvent.initial_funding,
        outcomes: parsedEvent.outcomes,
        outcomeCount: parsedEvent.outcome_count,
        isResolved: false,
      });

      // Fetch full market object to get remaining details with retry
      console.log("   📥 Fetching market object from chain...");
      let marketObjectFetched = false;
      const maxRetries = 3;
      const retryDelay = 1000; // 1 second

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const fetchStart = Date.now();
          const marketObject = await client.getObject({
            id: parsedEvent.market_id,
            options: { showContent: true },
          });
          const fetchTime = Date.now() - fetchStart;

          if (attempt > 1) {
            console.log(
              `   ✅ Market object fetched on attempt ${attempt} in ${fetchTime}ms`
            );
          } else {
            console.log(`   ✅ Market object fetched in ${fetchTime}ms`);
          }

          if (marketObject.data && "content" in marketObject.data) {
            const content = marketObject.data
              .content as unknown as SuiObjectContent;
            const fields = content.fields;

            if (
              fields.close_time &&
              fields.resolve_time &&
              fields.walrus_cid !== undefined
            ) {
              market.closeTime = parseInt(fields.close_time);
              market.resolveTime = parseInt(fields.resolve_time);
              market.walrusCid = fields.walrus_cid;
              marketObjectFetched = true;
              console.log(
                `   Close Time: ${new Date(market.closeTime).toISOString()}`
              );
              console.log(
                `   Resolve Time: ${new Date(market.resolveTime).toISOString()}`
              );
              console.log(`   Walrus CID: ${market.walrusCid}`);

              // Fetch category and privacy settings from Walrus evidence
              if (fields.walrus_cid) {
                console.log("   📥 Fetching metadata from Walrus evidence...");
                try {
                  const metadataStart = Date.now();

                  // Fetch category
                  const category = await getMarketCategory(fields.walrus_cid);
                  if (category) {
                    market.category = category;
                  }

                  const metadataTime = Date.now() - metadataStart;
                  console.log(
                    `   ✅ Metadata fetched in ${metadataTime}ms - Category: ${
                      category || "other"
                    }`
                  );
                } catch (error) {
                  console.error("   ⚠️  Error fetching metadata from Walrus:");
                  if (error instanceof Error) {
                    console.error(`      Error message: ${error.message}`);
                  }
                }
              }
              break; // Success, exit retry loop
            } else {
              console.error(
                `   ❌ Market object missing required fields (attempt ${attempt}/${maxRetries}):`
              );
              console.error(`      close_time: ${fields.close_time}`);
              console.error(`      resolve_time: ${fields.resolve_time}`);
              console.error(`      walrus_cid: ${fields.walrus_cid}`);
              if (attempt < maxRetries) {
                console.log(`   🔄 Retrying in ${retryDelay}ms...`);
                await new Promise((resolve) => setTimeout(resolve, retryDelay));
              }
            }
          } else {
            console.error(
              `   ❌ Market object data structure unexpected (attempt ${attempt}/${maxRetries})`
            );
            console.error(`      Has data: ${!!marketObject.data}`);
            console.error(
              `      Data type: ${
                marketObject.data ? typeof marketObject.data : "undefined"
              }`
            );
            if (attempt < maxRetries) {
              console.log(`   🔄 Retrying in ${retryDelay}ms...`);
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
            }
          }
        } catch (error) {
          console.error(
            `   ❌ Error fetching market object ${parsedEvent.market_id} (attempt ${attempt}/${maxRetries}):`
          );
          if (error instanceof Error) {
            console.error(`      Error message: ${error.message}`);
            if (attempt === maxRetries) {
              console.error(`      Error stack: ${error.stack}`);
            }
          } else {
            console.error(`      Error: ${JSON.stringify(error)}`);
          }
          if (attempt < maxRetries) {
            console.log(`   🔄 Retrying in ${retryDelay}ms...`);
            await new Promise((resolve) => setTimeout(resolve, retryDelay));
          }
        }
      }

      // Validate required fields before saving
      if (!marketObjectFetched) {
        throw new Error(
          `Failed to fetch required market object fields for ${parsedEvent.market_id}. Cannot save market without closeTime, resolveTime, and walrusCid.`
        );
      }

      // Set marketType based on outcome_count
      // Binary markets have 2 outcomes, multi-outcome have 3+
      if (parsedEvent.outcome_count > 2) {
        market.marketType = "multi-outcome";
        console.log(
          `   📊 Market type set to: multi-outcome (${parsedEvent.outcome_count} outcomes)`
        );
      } else {
        market.marketType = "binary";
        console.log(
          `   📊 Market type set to: binary (${parsedEvent.outcome_count} outcomes)`
        );
      }

      // Validate required fields
      // Note: resolveTime can be 0 (epoch start) which is a valid timestamp
      // walrusCid can be an empty string or test identifier for e2e tests
      if (
        market.closeTime === undefined ||
        market.closeTime === null ||
        market.resolveTime === undefined ||
        market.resolveTime === null ||
        market.walrusCid === undefined
      ) {
        throw new Error(
          `Required fields missing for market ${parsedEvent.market_id}: closeTime=${market.closeTime}, resolveTime=${market.resolveTime}, walrusCid=${market.walrusCid}`
        );
      }

      console.log("   💾 Saving market to database...");
      const saveStart = Date.now();
      try {
        await market.save();
        const saveTime = Date.now() - saveStart;
        console.log(`   ✅ Market saved in ${saveTime}ms`);
      } catch (saveError) {
        const saveTime = Date.now() - saveStart;
        console.error(
          `   ❌ Error saving market to database (took ${saveTime}ms):`
        );
        if (saveError instanceof Error) {
          console.error(`      Error message: ${saveError.message}`);
          console.error(`      Error stack: ${saveError.stack}`);
        } else {
          console.error(`      Error: ${JSON.stringify(saveError)}`);
        }
        throw saveError; // Re-throw to be caught by outer try-catch
      }

      // Create initial probability snapshot (50/50)
      console.log("   📊 Creating initial probability snapshot...");
      const snapshotStart = Date.now();
      await new ProbabilitySnapshot({
        marketId: parsedEvent.market_id,
        timestamp: parseInt(event.timestampMs || "0"),
        probabilityYes: 5000, // 50%
        qYes: 0,
        qNo: 0,
      }).save();
      const snapshotTime = Date.now() - snapshotStart;
      console.log(`   ✅ Snapshot created in ${snapshotTime}ms`);

      // Broadcast market creation via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        wsService.broadcastMarketCreated(
          parsedEvent.market_id,
          parsedEvent.statement,
          event.sender || ""
        );
      }

      const totalTime = Date.now() - handlerStart;
      console.log(
        `✅ [EVENT HANDLER] Market created: ${parsedEvent.market_id}`
      );
      console.log(`   Total processing time: ${totalTime}ms`);
    } catch (error) {
      const totalTime = Date.now() - handlerStart;
      console.error(`❌ [EVENT HANDLER] Error handling MarketCreated event:`);
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} MarketCreated event(s)`
  );
}

export async function handleSharesPurchasedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} SharesPurchased event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const eventStart = Date.now();
    console.log(
      `\n[${i + 1}/${events.length}] Processing SharesPurchased event...`
    );
    console.log(`   Event ID: ${event.id?.eventSeq || "N/A"}`);
    console.log(`   Transaction: ${event.id?.txDigest || "N/A"}`);
    console.log(`   Timestamp: ${event.timestampMs || "N/A"}`);

    try {
      if (!event.parsedJson) {
        console.error(`   ❌ Event has no parsedJson field`);
        console.error(`   Event structure: ${JSON.stringify(event, null, 2)}`);
        continue;
      }

      const parsedEvent = event.parsedJson as SharesPurchasedEvent;
      console.log(`   📊 Parsed event data:`);
      console.log(`      - market_id: ${parsedEvent.market_id}`);
      console.log(`      - buyer: ${parsedEvent.buyer}`);
      console.log(
        `      - outcome_index: ${
          parsedEvent.outcome_index
        } (type: ${typeof parsedEvent.outcome_index})`
      );
      console.log(
        `      - quantity: ${
          parsedEvent.quantity
        } (type: ${typeof parsedEvent.quantity})`
      );
      console.log(
        `      - cost: ${parsedEvent.cost} (type: ${typeof parsedEvent.cost})`
      );
      console.log(
        `      - fee: ${parsedEvent.fee} (type: ${typeof parsedEvent.fee})`
      );
      console.log(
        `      - new_probability: ${
          parsedEvent.new_probability
        } (type: ${typeof parsedEvent.new_probability})`
      );

      // Check if trade already exists
      console.log(`   🔍 Checking if trade already exists...`);
      const checkStart = Date.now();
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      const checkTime = Date.now() - checkStart;
      console.log(`   ✅ Check completed in ${checkTime}ms`);

      if (existingTrade) {
        console.log(`   ⏭️  Trade already indexed: ${event.id.txDigest}`);
        continue;
      }

      // Create trade record
      console.log(`   📝 Creating trade record...`);
      const timestamp = parseInt(event.timestampMs || "0");
      const saveStart = Date.now();

      // Convert string values to numbers if needed
      const tradeData = {
        marketId: parsedEvent.market_id,
        trader: parsedEvent.buyer,
        outcomeIndex:
          typeof parsedEvent.outcome_index === "string"
            ? parseInt(parsedEvent.outcome_index)
            : parsedEvent.outcome_index,
        quantity:
          typeof parsedEvent.quantity === "string"
            ? parseInt(parsedEvent.quantity)
            : parsedEvent.quantity,
        cost:
          typeof parsedEvent.cost === "string"
            ? parseInt(parsedEvent.cost)
            : parsedEvent.cost,
        timestamp,
        txDigest: event.id.txDigest,
        probabilityAfter:
          typeof parsedEvent.new_probability === "string"
            ? parseInt(parsedEvent.new_probability)
            : parsedEvent.new_probability,
        isSell: false,
      };

      console.log(
        `   📝 Trade data to save:`,
        JSON.stringify(tradeData, null, 2)
      );

      await new Trade(tradeData).save();
      const saveTime = Date.now() - saveStart;
      console.log(`   ✅ Trade saved in ${saveTime}ms`);

      // Update analytics
      console.log(`   📊 Updating market stats...`);
      const analyticsStart = Date.now();
      try {
        await updateMarketStats(
          parsedEvent.market_id,
          parsedEvent.buyer,
          typeof parsedEvent.outcome_index === "string"
            ? parseInt(parsedEvent.outcome_index) === 0
            : parsedEvent.outcome_index === 0,
          typeof parsedEvent.cost === "string"
            ? parseInt(parsedEvent.cost)
            : parsedEvent.cost,
          timestamp
        );
        await updateUserStatsOnTrade(
          parsedEvent.buyer,
          parsedEvent.market_id,
          typeof parsedEvent.cost === "string"
            ? parseInt(parsedEvent.cost)
            : parsedEvent.cost
        );
        const analyticsTime = Date.now() - analyticsStart;
        console.log(`   ✅ Analytics updated in ${analyticsTime}ms`);
      } catch (analyticsError) {
        const analyticsTime = Date.now() - analyticsStart;
        console.error(`   ❌ Analytics update failed after ${analyticsTime}ms`);
        console.error(
          `   Error: ${
            analyticsError instanceof Error
              ? analyticsError.message
              : String(analyticsError)
          }`
        );
        // Don't throw - analytics failure shouldn't stop trade indexing
      }

      // Create probability snapshot
      console.log(`   📊 Creating probability snapshot...`);
      const snapshotStart = Date.now();
      // Note: qYes and qNo are set to 0 as outcome_shares VecMap extraction requires parsing
      const qYes = 0;
      const qNo = 0;
      const probValue =
        typeof parsedEvent.new_probability === "string"
          ? parseInt(parsedEvent.new_probability)
          : parsedEvent.new_probability;

      try {
        await new ProbabilitySnapshot({
          marketId: parsedEvent.market_id,
          timestamp: parseInt(event.timestampMs || "0"),
          probabilityYes: probValue,
          qYes,
          qNo,
        }).save();
        const snapshotTime = Date.now() - snapshotStart;
        console.log(`   ✅ Probability snapshot created in ${snapshotTime}ms`);
      } catch (snapshotError) {
        const snapshotTime = Date.now() - snapshotStart;
        console.error(
          `   ❌ Probability snapshot creation failed after ${snapshotTime}ms`
        );
        console.error(
          `   Error: ${
            snapshotError instanceof Error
              ? snapshotError.message
              : String(snapshotError)
          }`
        );
        // Don't throw - snapshot failure shouldn't stop trade indexing
      }

      // Broadcast trade and probability update via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        // Get market info for activity feed
        const market = await Market.findOne({
          marketId: parsedEvent.market_id,
        });
        const statement = market?.statement || "Unknown market";
        const outcomes = market?.outcomes || ["YES", "NO"];
        const outcomeName =
          outcomes[parsedEvent.outcome_index] ||
          `Outcome ${parsedEvent.outcome_index}`;

        wsService.broadcastTrade(
          parsedEvent.market_id,
          parsedEvent.buyer,
          outcomeName.toLowerCase(),
          parsedEvent.cost,
          parsedEvent.new_probability,
          statement
        );

        wsService.broadcastProbabilityUpdate(
          parsedEvent.market_id,
          parsedEvent.new_probability,
          qYes,
          qNo
        );
      }

      const eventTime = Date.now() - eventStart;
      console.log(
        `✅ Trade indexed in ${eventTime}ms: Outcome ${parsedEvent.outcome_index}, quantity: ${parsedEvent.quantity}`
      );
    } catch (error) {
      const eventTime = Date.now() - eventStart;
      console.error(
        `❌ Error handling SharesPurchased event (took ${eventTime}ms):`
      );
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.error(`   Event data: ${JSON.stringify(event, null, 2)}`);
      // Continue processing other events even if one fails
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} SharesPurchased event(s)`
  );
}

export async function handleSharesSoldEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as SharesSoldEvent;

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      if (existingTrade) {
        console.log(`⏭️  Sell trade already indexed: ${event.id.txDigest}`);
        continue;
      }

      // Create trade record for sell
      const timestamp = parseInt(event.timestampMs || "0");
      await new Trade({
        marketId: parsedEvent.market_id,
        trader: parsedEvent.seller,
        outcomeIndex: parsedEvent.outcome_index,
        quantity: parsedEvent.quantity,
        cost: parsedEvent.refund, // For sell, cost is the refund amount
        timestamp,
        txDigest: event.id.txDigest,
        probabilityAfter: parsedEvent.new_probability,
        isSell: true,
      }).save();

      // Update Position record - decrease shares for the sold outcome
      const positionSide = parsedEvent.outcome_index === 0 ? "YES" : "NO";
      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (market) {
        const existingPosition = await Position.findOne({
          trader: parsedEvent.seller,
          marketId: parsedEvent.market_id,
          position: positionSide,
        });

        if (existingPosition) {
          // Calculate new shares (subtract sold quantity)
          const newShares = Math.max(
            0,
            existingPosition.shares - parsedEvent.quantity
          );

          if (newShares > 0) {
            // Update position with reduced shares
            // Keep avgEntryPrice and totalCost the same (FIFO - we're selling from the position)
            existingPosition.shares = newShares;
            existingPosition.lastUpdated = new Date(timestamp);
            await existingPosition.save();
          } else {
            // Position fully closed, remove it
            await Position.deleteOne({
              trader: parsedEvent.seller,
              marketId: parsedEvent.market_id,
              position: positionSide,
            });
          }
        } else {
          console.warn(
            `⚠️  Position not found for sell: ${parsedEvent.seller} on market ${parsedEvent.market_id} ${positionSide}`
          );
        }
      }

      // Update analytics
      await updateMarketStats(
        parsedEvent.market_id,
        parsedEvent.seller,
        parsedEvent.outcome_index === 0, // Convert outcome_index to boolean for analytics
        parsedEvent.refund, // Use refund amount for volume tracking
        timestamp
      );

      await updateUserStatsOnTrade(
        parsedEvent.seller,
        parsedEvent.market_id,
        parsedEvent.refund
      );

      // Create probability snapshot
      const qYes = 0;
      const qNo = 0;
      await new ProbabilitySnapshot({
        marketId: parsedEvent.market_id,
        timestamp: parseInt(event.timestampMs || "0"),
        probabilityYes: parsedEvent.new_probability,
        qYes,
        qNo,
      }).save();

      // Broadcast trade and probability update via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        // Get market info for activity feed
        const marketInfo = await Market.findOne({
          marketId: parsedEvent.market_id,
        });
        const statement = marketInfo?.statement || "Unknown market";
        const outcomes = marketInfo?.outcomes || ["YES", "NO"];
        const outcomeName =
          outcomes[parsedEvent.outcome_index] ||
          `Outcome ${parsedEvent.outcome_index}`;

        wsService.broadcastTrade(
          parsedEvent.market_id,
          parsedEvent.seller,
          outcomeName.toLowerCase(),
          parsedEvent.refund,
          parsedEvent.new_probability,
          statement
        );

        wsService.broadcastProbabilityUpdate(
          parsedEvent.market_id,
          parsedEvent.new_probability,
          qYes,
          qNo
        );
      }

      console.log(
        "✅ Sell trade indexed: Outcome",
        parsedEvent.outcome_index,
        "quantity:",
        parsedEvent.quantity,
        "refund:",
        parsedEvent.refund
      );
    } catch (error) {
      console.error("Error handling SharesSold event:", error);
    }
  }
}

export async function handleMarketResolvedEvents(
  events: SuiEvent[]
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as MarketResolvedEvent;

      const market = await Market.findOneAndUpdate(
        { marketId: parsedEvent.market_id },
        {
          isResolved: true,
          winningOutcomeIndex: parsedEvent.winning_outcome,
          finalProbability: parsedEvent.final_probability,
        },
        { new: true }
      );

      // Broadcast market resolution via WebSocket
      if (market) {
        const wsService = getWebSocketService();
        if (wsService) {
          wsService.broadcastMarketResolved(
            parsedEvent.market_id,
            parsedEvent.winning_outcome,
            parsedEvent.winning_outcome_name,
            market.statement
          );
        }
      }

      console.log(
        "✅ Market resolved:",
        parsedEvent.market_id,
        "Winning outcome:",
        parsedEvent.winning_outcome,
        `(${parsedEvent.winning_outcome_name})`
      );
    } catch (error) {
      console.error("Error handling MarketResolved event:", error);
    }
  }
}

interface EarlyResolutionRequestedEvent {
  market_id: string;
  requester: string;
  seal_blob_id: string;
  timestamp: number;
}

interface EarlyResolutionCompletedEvent {
  market_id: string;
  outcome: boolean;
  evidence_summary: string;
  resolved_at: number;
  early: boolean;
}

export async function handleEarlyResolutionRequestedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as EarlyResolutionRequestedEvent;
      const requestTimestamp =
        typeof parsedEvent.timestamp === "string"
          ? parseInt(parsedEvent.timestamp, 10)
          : parsedEvent.timestamp;

      // Update market to track early resolution request
      const updatedMarket = await Market.findOneAndUpdate(
        { marketId: parsedEvent.market_id },
        {
          $set: {
            hasEarlyResolutionRequest: true,
            earlyResolutionRequestedAt: requestTimestamp,
            earlyResolutionRequester: parsedEvent.requester,
            earlyResolutionSealUrl: parsedEvent.seal_blob_id,
          },
        },
        { new: true }
      );

      if (!updatedMarket) {
        console.warn(
          `⚠️  Market not found for early resolution request: ${parsedEvent.market_id}`
        );
        continue;
      }

      const wsService = getWebSocketService();
      if (wsService) {
        wsService.broadcastEarlyResolutionRequested(
          parsedEvent.market_id,
          parsedEvent.requester,
          parsedEvent.seal_blob_id,
          updatedMarket.statement
        );
      }

      console.log(
        "   ✅ Market metadata updated with early resolution request flags"
      );

      console.log(
        "🔔 Early resolution requested:",
        parsedEvent.market_id,
        "Requester:",
        parsedEvent.requester,
        "SEAL URL:",
        parsedEvent.seal_blob_id
      );
    } catch (error) {
      console.error("Error handling EarlyResolutionRequested event:", error);
    }
  }
}

export async function handleEarlyResolutionCompletedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as EarlyResolutionCompletedEvent;

      // Update market as resolved (early resolution also resolves the market)
      // Note: EarlyResolutionCompleted is emitted along with MarketResolved
      // but we handle it separately to track that it was an early resolution
      await Market.updateOne(
        { marketId: parsedEvent.market_id },
        {
          isResolved: true,
          outcome: parsedEvent.outcome,
          // Note: finalProbability might not be in this event,
          // but MarketResolved event will also be emitted with it
        }
      );

      console.log(
        "✅ Market resolved early:",
        parsedEvent.market_id,
        "Outcome:",
        parsedEvent.outcome ? "YES" : "NO",
        "Evidence summary:",
        parsedEvent.evidence_summary.substring(0, 50) + "..."
      );
    } catch (error) {
      console.error("Error handling EarlyResolutionCompleted event:", error);
    }
  }
}

// Comment event interfaces
interface CommentPostedEvent {
  comment_id: number;
  market_id: string;
  author: string;
  walrus_cid: string;
  timestamp: number;
  parent_id?: number;
  is_encrypted: boolean;
  unlock_price: number;
}

interface CommentUpvotedEvent {
  comment_id: number;
  market_id: string;
  voter: string;
  new_total: number;
}

interface CommentPurchasedEvent {
  comment_id: number;
  market_id: string;
  purchaser: string;
  price_paid: number;
  author: string;
}

interface CommentDeletedEvent {
  comment_id: number;
  market_id: string;
  author: string;
}

// Comment event handlers
export async function handleCommentPostedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💬 [EVENT HANDLER] Processing ${events.length} CommentPosted event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as CommentPostedEvent;
      console.log(`   Comment ID: ${parsedEvent.comment_id}`);
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(`   Author: ${parsedEvent.author}`);

      // Check if comment already exists
      const existingComment = await Comment.findOne({
        commentId: parsedEvent.comment_id,
      });

      if (existingComment) {
        console.log(
          `   ⏭️  Comment already indexed: ${parsedEvent.comment_id}`
        );
        continue;
      }

      // Create new comment
      const comment = new Comment({
        commentId: parsedEvent.comment_id,
        marketId: parsedEvent.market_id,
        author: parsedEvent.author,
        walrusCid: parsedEvent.walrus_cid,
        timestamp: parsedEvent.timestamp,
        parentId: parsedEvent.parent_id,
        isEncrypted: parsedEvent.is_encrypted,
        unlockPrice: parsedEvent.unlock_price,
        upvotes: 0,
        upvoters: [],
        purchasers: [],
        earningsAmount: 0,
      });

      await comment.save();
      console.log(
        `   ✅ Comment indexed: ${parsedEvent.comment_id} on market ${parsedEvent.market_id}`
      );
    } catch (error) {
      console.error("Error handling CommentPosted event:", error);
    }
  }
}

export async function handleCommentUpvotedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `👍 [EVENT HANDLER] Processing ${events.length} CommentUpvoted event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as CommentUpvotedEvent;

      // Update comment upvote count and add voter
      await Comment.updateOne(
        { commentId: parsedEvent.comment_id },
        {
          upvotes: parsedEvent.new_total,
          $addToSet: { upvoters: parsedEvent.voter },
        }
      );

      console.log(
        `   ✅ Comment ${parsedEvent.comment_id} upvoted by ${parsedEvent.voter}, total: ${parsedEvent.new_total}`
      );
    } catch (error) {
      console.error("Error handling CommentUpvoted event:", error);
    }
  }
}

export async function handleCommentPurchasedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} CommentPurchased event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as CommentPurchasedEvent;

      // Update comment with new purchaser and earnings
      await Comment.updateOne(
        { commentId: parsedEvent.comment_id },
        {
          $addToSet: { purchasers: parsedEvent.purchaser },
          $inc: { earningsAmount: parsedEvent.price_paid },
        }
      );

      console.log(
        `   ✅ Comment ${parsedEvent.comment_id} purchased by ${parsedEvent.purchaser} for ${parsedEvent.price_paid}`
      );
    } catch (error) {
      console.error("Error handling CommentPurchased event:", error);
    }
  }
}

export async function handleCommentDeletedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `🗑️ [EVENT HANDLER] Processing ${events.length} CommentDeleted event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as CommentDeletedEvent;

      // Delete comment from database
      await Comment.deleteOne({ commentId: parsedEvent.comment_id });

      console.log(`   ✅ Comment ${parsedEvent.comment_id} deleted`);
    } catch (error) {
      console.error("Error handling CommentDeleted event:", error);
    }
  }
}

// Sealed market event interfaces
interface SealedMarketCreatedEvent {
  market_id: string;
  statement: string;
  outcomes: string[];
  outcome_count: number;
  liquidity_param: number;
  max_loss: number;
  key_server_count: number;
  threshold: number;
}

interface SealedTradeExecutedEvent {
  market_id: string;
  outcome_probabilities: number[];
  total_volume: number;
  timestamp: number;
}

interface SealedMarketResolvedEvent {
  market_id: string;
  winning_outcome: number;
  winning_outcome_name: string;
  final_probabilities: number[];
}

export async function handleSealedMarketCreatedEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} SealedMarketCreated event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    console.log(
      `\n[${i + 1}/${events.length}] Processing SealedMarketCreated event...`
    );
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);

    try {
      const parsedEvent = event.parsedJson as SealedMarketCreatedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Statement: ${parsedEvent.statement.substring(0, 100)}...`
      );
      console.log(`   Outcomes: ${parsedEvent.outcomes.join(", ")}`);
      console.log(`   Outcome Count: ${parsedEvent.outcome_count}`);
      console.log(
        `   Threshold: ${parsedEvent.threshold}/${parsedEvent.key_server_count}`
      );

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });

      if (existingMarket) {
        console.log(
          `   ⏭️  Sealed market already indexed: ${parsedEvent.market_id}`
        );
        continue;
      }

      // Set marketType based on outcome_count
      const marketType =
        parsedEvent.outcome_count > 2 ? "multi-outcome" : "binary";

      // Create sealed market record
      const market = new Market({
        marketId: parsedEvent.market_id,
        statement: parsedEvent.statement,
        creator: event.sender || "",
        createdAt: parseInt(event.timestampMs || "0"),
        closeTime: 0,
        resolveTime: 0,
        walrusCid: "",
        liquidityParam: parsedEvent.liquidity_param,
        outcomes: parsedEvent.outcomes,
        outcomeCount: parsedEvent.outcome_count,
        marketType: marketType,
        isResolved: false,
        privacyMode: "private",
        sealEnabled: true,
        sealThreshold: parsedEvent.threshold,
      });

      // Fetch full market object to get remaining details
      try {
        const marketObject = await client.getObject({
          id: parsedEvent.market_id,
          options: { showContent: true },
        });

        if (
          marketObject.data?.content &&
          marketObject.data.content.dataType === "moveObject"
        ) {
          const fields = marketObject.data.content.fields as Record<
            string,
            unknown
          >;

          market.closeTime = parseInt(String(fields.close_time ?? "0"));
          market.resolveTime = parseInt(String(fields.resolve_time ?? "0"));
          market.walrusCid = String(fields.walrus_cid || "");

          // Extract SEAL configuration
          if (fields.key_servers) {
            market.keyServers = fields.key_servers as string[];
          }
          if (fields.public_keys) {
            market.publicKeys = fields.public_keys as string[];
          }

          // Fetch Walrus metadata for category
          if (market.walrusCid) {
            try {
              const category = await getMarketCategory(market.walrusCid);
              market.category = category;
            } catch (error) {
              console.log(`   ⚠️  Could not fetch Walrus metadata: ${error}`);
            }
          }
        }
      } catch (error) {
        console.log(`   ⚠️  Could not fetch market object: ${error}`);
      }

      await market.save();
      console.log(`   ✅ Sealed market created: ${parsedEvent.market_id}`);

      // Broadcast via WebSocket
      const ws = getWebSocketService();
      if (ws) {
        ws.broadcastMarketUpdate(parsedEvent.market_id);
      }
    } catch (error) {
      console.error(`   ❌ Error processing SealedMarketCreated event:`, error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} SealedMarketCreated event(s)`
  );
}

export async function handleSealedTradeExecutedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} SealedTradeExecuted event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    console.log(
      `\n[${i + 1}/${events.length}] Processing SealedTradeExecuted event...`
    );

    try {
      const parsedEvent = event.parsedJson as SealedTradeExecutedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      // For binary markets, outcome_probabilities[0] is YES probability
      const yesProbability = parsedEvent.outcome_probabilities?.[0] || 0;
      console.log(`   New Probability: ${yesProbability / 100}%`);
      console.log(`   Volume: ${parsedEvent.total_volume / 1_000_000_000} SUI`);

      // Find market
      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
        console.log(`   ⚠️  Market not found: ${parsedEvent.market_id}`);
        continue;
      }

      // Update market probability (ONLY aggregate data, no individual trade details)
      market.currentProbability = yesProbability / 100; // Convert from basis points
      market.totalVolume = (market.totalVolume || 0) + parsedEvent.total_volume;
      // Note: Sealed markets use outcome_shares VecMap, not q_yes/q_no fields
      market.qYes = 0;
      market.qNo = 0;

      await market.save();

      // Save probability snapshot
      await new ProbabilitySnapshot({
        marketId: parsedEvent.market_id,
        timestamp: parsedEvent.timestamp,
        probabilityYes: yesProbability,
        qYes: 0,
        qNo: 0,
      }).save();

      console.log(
        `   ✅ Sealed trade processed for market: ${parsedEvent.market_id}`
      );

      // Broadcast via WebSocket (only probability change, no trader data)
      const ws = getWebSocketService();
      if (ws) {
        ws.broadcastMarketUpdate(parsedEvent.market_id);
      }
    } catch (error) {
      console.error(`   ❌ Error processing SealedTradeExecuted event:`, error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} SealedTradeExecuted event(s)`
  );
}

export async function handleSealedMarketResolvedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} SealedMarketResolved event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    console.log(
      `\n[${i + 1}/${events.length}] Processing SealedMarketResolved event...`
    );

    try {
      const parsedEvent = event.parsedJson as SealedMarketResolvedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Winning Outcome: ${parsedEvent.winning_outcome} (${parsedEvent.winning_outcome_name})`
      );

      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
        console.log(`   ⚠️  Market not found: ${parsedEvent.market_id}`);
        continue;
      }

      market.isResolved = true;
      market.winningOutcomeIndex = parsedEvent.winning_outcome;
      market.finalProbability =
        (parsedEvent.final_probabilities[parsedEvent.winning_outcome] || 0) /
        100;

      await market.save();

      console.log(`   ✅ Sealed market resolved: ${parsedEvent.market_id}`);

      // Note: Market stats are updated per trade, not on resolution
      // If needed, we can add a separate function to finalize market stats on resolution

      // Broadcast via WebSocket
      const ws = getWebSocketService();
      if (ws) {
        ws.broadcastMarketUpdate(parsedEvent.market_id);
      }
    } catch (error) {
      console.error(
        `   ❌ Error processing SealedMarketResolved event:`,
        error
      );
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} SealedMarketResolved event(s)`
  );
}

// ========== Protocol Treasury Event Handlers ==========

interface FeeCollectedEvent {
  market_id: string;
  trader: string;
  fee_amount: number;
  total_fees: number;
}

interface FeesWithdrawnEvent {
  admin: string;
  amount: number;
  remaining_balance: number;
}

export async function handleFeeCollectedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} FeeCollected event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as FeeCollectedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(`   Trader: ${parsedEvent.trader}`);
      console.log(
        `   Fee Amount: ${parsedEvent.fee_amount / 1_000_000_000} SUI`
      );
      console.log(
        `   Total Fees: ${parsedEvent.total_fees / 1_000_000_000} SUI`
      );

      // Update market stats with fee information
      // Note: This could be used for analytics and revenue tracking
      // For now, we'll just log it. Can be extended to update MarketStats model

      console.log(
        `   ✅ Fee collected: ${
          parsedEvent.fee_amount / 1_000_000_000
        } SUI from trader ${parsedEvent.trader}`
      );
    } catch (error) {
      console.error("Error handling FeeCollected event:", error);
    }
  }
}

export async function handleFeesWithdrawnEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💸 [EVENT HANDLER] Processing ${events.length} FeesWithdrawn event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as FeesWithdrawnEvent;
      console.log(`   Admin: ${parsedEvent.admin}`);
      console.log(
        `   Amount Withdrawn: ${parsedEvent.amount / 1_000_000_000} SUI`
      );
      console.log(
        `   Remaining Balance: ${
          parsedEvent.remaining_balance / 1_000_000_000
        } SUI`
      );

      // Log admin fee withdrawal for audit purposes
      console.log(
        `   ✅ Fees withdrawn: ${
          parsedEvent.amount / 1_000_000_000
        } SUI by admin ${parsedEvent.admin}`
      );
    } catch (error) {
      console.error("Error handling FeesWithdrawn event:", error);
    }
  }
}

// ========== Oracle Event Handlers ==========

interface OracleCreatedEvent {
  oracle_id: string;
  oracle_address: string;
  timestamp: number;
}

interface OracleRegisteredEvent {
  oracle_address: string;
  reputation_id: string;
  timestamp: number;
}

interface ResolutionRecordedEvent {
  oracle_address: string;
  market_id: string;
  was_correct: boolean;
  confidence: number;
  response_time_ms: number;
  new_reputation_score: number;
}

export async function handleOracleCreatedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `🔮 [EVENT HANDLER] Processing ${events.length} OracleCreated event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as OracleCreatedEvent;
      console.log(`   Oracle ID: ${parsedEvent.oracle_id}`);
      console.log(`   Oracle Address: ${parsedEvent.oracle_address}`);

      // Check if oracle already exists
      const { Oracle } = await import("../models/Oracle");
      const existingOracle = await Oracle.findOne({
        address: parsedEvent.oracle_address,
      });

      if (existingOracle) {
        console.log(
          `   ⏭️  Oracle already indexed: ${parsedEvent.oracle_address}`
        );
        continue;
      }

      // Create oracle record
      const oracle = new Oracle({
        address: parsedEvent.oracle_address,
        oracleId: parsedEvent.oracle_id,
        name: `Oracle ${parsedEvent.oracle_address.substring(0, 8)}`,
        type: "admin",
        isActive: true,
        createdAt: new Date(
          parsedEvent.timestamp || parseInt(event.timestampMs || "0")
        ),
      });

      await oracle.save();
      console.log(`   ✅ Oracle created: ${parsedEvent.oracle_address}`);
    } catch (error) {
      console.error("Error handling OracleCreated event:", error);
    }
  }
}

export async function handleOracleRegisteredEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `📝 [EVENT HANDLER] Processing ${events.length} OracleRegistered event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as OracleRegisteredEvent;
      console.log(`   Oracle Address: ${parsedEvent.oracle_address}`);
      console.log(`   Reputation ID: ${parsedEvent.reputation_id}`);

      // Update or create oracle record with reputation info
      const { Oracle } = await import("../models/Oracle");
      await Oracle.findOneAndUpdate(
        { address: parsedEvent.oracle_address },
        {
          "onChain.oracleReputationId": parsedEvent.reputation_id,
          "onChain.registeredOnChain": true,
          "onChain.lastSyncedAt": new Date(
            parsedEvent.timestamp || parseInt(event.timestampMs || "0")
          ),
          isActive: true,
          $setOnInsert: {
            oracleId: parsedEvent.reputation_id,
            name: `Oracle ${parsedEvent.oracle_address.substring(0, 8)}`,
            type: "admin",
          },
        },
        { upsert: true, new: true }
      );

      console.log(`   ✅ Oracle registered: ${parsedEvent.oracle_address}`);
    } catch (error) {
      console.error("Error handling OracleRegistered event:", error);
    }
  }
}

export async function handleResolutionRecordedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `📊 [EVENT HANDLER] Processing ${events.length} ResolutionRecorded event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as ResolutionRecordedEvent;
      console.log(`   Oracle Address: ${parsedEvent.oracle_address}`);
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(`   Was Correct: ${parsedEvent.was_correct}`);
      console.log(`   Confidence: ${parsedEvent.confidence}%`);
      console.log(`   Response Time: ${parsedEvent.response_time_ms}ms`);
      console.log(
        `   New Reputation Score: ${parsedEvent.new_reputation_score}`
      );

      // Update oracle reputation
      const { Oracle } = await import("../models/Oracle");
      const oracle = await Oracle.findOne({
        address: parsedEvent.oracle_address,
      });

      if (oracle) {
        // Update reputation metrics
        if (!oracle.onChain) {
          oracle.onChain = {
            registeredOnChain: false,
          };
        }
        oracle.onChain.reputationScore = parsedEvent.new_reputation_score;
        oracle.onChain.lastSyncedAt = new Date(
          parseInt(event.timestampMs || "0")
        );
        oracle.totalResolutions = (oracle.totalResolutions || 0) + 1;
        if (parsedEvent.was_correct) {
          oracle.correctResolutions = (oracle.correctResolutions || 0) + 1;
        }
        await oracle.save();
      }

      // Note: OracleResolution model is for multi-oracle voting, not individual resolution records
      // We'll just update the Oracle model for now

      console.log(
        `   ✅ Resolution recorded for oracle ${parsedEvent.oracle_address} on market ${parsedEvent.market_id}`
      );
    } catch (error) {
      console.error("Error handling ResolutionRecorded event:", error);
    }
  }
}

// ========== Admin Event Handlers ==========

interface AdminAddedEvent {
  admin_address: string;
  added_by: string;
  timestamp: number;
}

interface AdminRemovedEvent {
  admin_address: string;
  removed_by: string;
  timestamp: number;
}

export async function handleAdminAddedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `👤 [EVENT HANDLER] Processing ${events.length} AdminAdded event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as AdminAddedEvent;
      console.log(`   Admin Address: ${parsedEvent.admin_address}`);
      console.log(`   Added By: ${parsedEvent.added_by}`);

      // Log admin addition for audit purposes
      // Note: Could create an Admin model if needed for tracking
      console.log(
        `   ✅ Admin added: ${parsedEvent.admin_address} by ${parsedEvent.added_by}`
      );
    } catch (error) {
      console.error("Error handling AdminAdded event:", error);
    }
  }
}

export async function handleAdminRemovedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `🗑️ [EVENT HANDLER] Processing ${events.length} AdminRemoved event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as AdminRemovedEvent;
      console.log(`   Admin Address: ${parsedEvent.admin_address}`);
      console.log(`   Removed By: ${parsedEvent.removed_by}`);

      // Log admin removal for audit purposes
      console.log(
        `   ✅ Admin removed: ${parsedEvent.admin_address} by ${parsedEvent.removed_by}`
      );
    } catch (error) {
      console.error("Error handling AdminRemoved event:", error);
    }
  }
}

// ========== LMSR Market Additional Events ==========

interface ResolutionRequestedEvent {
  market_id: string;
  statement: string;
  walrus_cid: string;
}

export async function handleResolutionRequestedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `⏰ [EVENT HANDLER] Processing ${events.length} ResolutionRequested event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as ResolutionRequestedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Statement: ${parsedEvent.statement.substring(0, 100)}...`
      );

      // Log resolution request - MarketResolved event will handle the actual resolution
      // This event is informational and indicates the market is ready for resolution
      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
        console.warn(
          `⚠️  Market not found for resolution request: ${parsedEvent.market_id}`
        );
        continue;
      }

      console.log(
        `   ✅ Resolution requested for market: ${parsedEvent.market_id}`
      );
    } catch (error) {
      console.error("Error handling ResolutionRequested event:", error);
    }
  }
}

// ========== Comments Additional Events ==========

interface PurchaserKeyStoredEvent {
  comment_id: string;
  purchaser: string;
  key_cid: string;
}

export async function handlePurchaserKeyStoredEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `🔑 [EVENT HANDLER] Processing ${events.length} PurchaserKeyStored event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as PurchaserKeyStoredEvent;
      console.log(`   Comment ID: ${parsedEvent.comment_id}`);
      console.log(`   Purchaser: ${parsedEvent.purchaser}`);
      console.log(`   Key CID: ${parsedEvent.key_cid}`);

      // Log purchaser key storage - key CID is stored on-chain
      // The key CID can be fetched from chain when needed for decryption
      console.log(
        `   ✅ Purchaser key stored for comment ${parsedEvent.comment_id} (purchaser: ${parsedEvent.purchaser})`
      );
    } catch (error) {
      console.error("Error handling PurchaserKeyStored event:", error);
    }
  }
}
