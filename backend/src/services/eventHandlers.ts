import { SuiEvent, SuiClient } from "@mysten/sui/client";
import Market from "../models/Market";
import Trade from "../models/Trade";
import ProbabilitySnapshot from "../models/ProbabilitySnapshot";
import Comment from "../models/Comment";
import { getWebSocketService } from "./WebSocketService";
import { getMarketCategory, getMarketPrivacySettings } from "../lib/walrus";
import { updateMarketStats, updateUserStatsOnTrade } from "./analyticsService";

interface MarketCreatedEvent {
  market_id: string;
  statement: string;
  liquidity_param: number;
  max_loss: number;
}

interface SharesPurchasedEvent {
  market_id: string;
  buyer: string;
  side: boolean;
  quantity: number;
  cost: number;
  fee: number; // Fee collected from this trade
  new_probability: number;
}

interface MarketResolvedEvent {
  market_id: string;
  outcome: boolean;
  final_yes_probability: number;
}

interface SuiObjectContent {
  fields: {
    close_time: string;
    resolve_time: string;
    walrus_cid: string;
    q_yes?: string;
    q_no?: string;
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
      console.log(`   Liquidity Param: ${parsedEvent.liquidity_param}`);
      console.log(`   Max Loss: ${parsedEvent.max_loss}`);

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
        maxLoss: parsedEvent.max_loss,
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
            console.log(`   ✅ Market object fetched on attempt ${attempt} in ${fetchTime}ms`);
          } else {
            console.log(`   ✅ Market object fetched in ${fetchTime}ms`);
          }

          if (marketObject.data && "content" in marketObject.data) {
            const content = marketObject.data
              .content as unknown as SuiObjectContent;
            const fields = content.fields;

            if (fields.close_time && fields.resolve_time && fields.walrus_cid !== undefined) {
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

                  // Fetch privacy settings
                  const privacySettings = await getMarketPrivacySettings(fields.walrus_cid);
                  if (privacySettings.privacyMode) {
                    market.privacyMode = privacySettings.privacyMode;
                    market.sealEnabled = privacySettings.sealEnabled;
                    market.nautilusEnabled = privacySettings.nautilusEnabled;
                    market.anonymizeTraders = privacySettings.anonymizeTraders;
                  }

                  const metadataTime = Date.now() - metadataStart;
                  console.log(
                    `   ✅ Metadata fetched in ${metadataTime}ms - Category: ${category || 'other'}, Privacy: ${privacySettings.privacyMode || 'public'}`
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
              console.error(`   ❌ Market object missing required fields (attempt ${attempt}/${maxRetries}):`);
              console.error(`      close_time: ${fields.close_time}`);
              console.error(`      resolve_time: ${fields.resolve_time}`);
              console.error(`      walrus_cid: ${fields.walrus_cid}`);
              if (attempt < maxRetries) {
                console.log(`   🔄 Retrying in ${retryDelay}ms...`);
                await new Promise(resolve => setTimeout(resolve, retryDelay));
              }
            }
          } else {
            console.error(`   ❌ Market object data structure unexpected (attempt ${attempt}/${maxRetries})`);
            console.error(`      Has data: ${!!marketObject.data}`);
            console.error(`      Data type: ${marketObject.data ? typeof marketObject.data : 'undefined'}`);
            if (attempt < maxRetries) {
              console.log(`   🔄 Retrying in ${retryDelay}ms...`);
              await new Promise(resolve => setTimeout(resolve, retryDelay));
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
            await new Promise(resolve => setTimeout(resolve, retryDelay));
          }
        }
      }

      // Validate required fields before saving
      if (!marketObjectFetched) {
        throw new Error(
          `Failed to fetch required market object fields for ${parsedEvent.market_id}. Cannot save market without closeTime, resolveTime, and walrusCid.`
        );
      }

      if (!market.closeTime || !market.resolveTime || market.walrusCid === undefined) {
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
        console.error(`   ❌ Error saving market to database (took ${saveTime}ms):`);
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
  client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as SharesPurchasedEvent;

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      if (existingTrade) {
        console.log(`⏭️  Trade already indexed: ${event.id.txDigest}`);
        continue;
      }

      // Create trade record
      const timestamp = parseInt(event.timestampMs || "0");
      await new Trade({
        marketId: parsedEvent.market_id,
        trader: parsedEvent.buyer,
        side: parsedEvent.side,
        quantity: parsedEvent.quantity,
        cost: parsedEvent.cost,
        timestamp,
        txDigest: event.id.txDigest,
        probabilityAfter: parsedEvent.new_probability,
      }).save();

      // Update analytics
      await updateMarketStats(
        parsedEvent.market_id,
        parsedEvent.buyer,
        parsedEvent.side,
        parsedEvent.cost,
        timestamp
      );

      await updateUserStatsOnTrade(
        parsedEvent.buyer,
        parsedEvent.market_id,
        parsedEvent.cost
      );

      // Fetch current market state for qYes and qNo
      try {
        const marketObject = await client.getObject({
          id: parsedEvent.market_id,
          options: { showContent: true },
        });

        if (marketObject.data && "content" in marketObject.data) {
          const content = marketObject.data
            .content as unknown as SuiObjectContent;
          const fields = content.fields;

          const qYes = parseInt(fields.q_yes || "0");
          const qNo = parseInt(fields.q_no || "0");

          // Create probability snapshot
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
            // Get market statement for activity feed
            const market = await Market.findOne({ marketId: parsedEvent.market_id });
            const statement = market?.statement || "Unknown market";

            wsService.broadcastTrade(
              parsedEvent.market_id,
              parsedEvent.buyer,
              parsedEvent.side ? "yes" : "no",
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
        }
      } catch (error) {
        console.error(
          `Error fetching market object for trade ${parsedEvent.market_id}:`,
          error
        );
      }

      console.log(
        "✅ Trade indexed:",
        parsedEvent.side ? "YES" : "NO",
        "quantity:",
        parsedEvent.quantity
      );
    } catch (error) {
      console.error("Error handling SharesPurchased event:", error);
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
          outcome: parsedEvent.outcome,
          finalProbability: parsedEvent.final_yes_probability,
        },
        { new: true }
      );

      // Broadcast market resolution via WebSocket
      if (market) {
        const wsService = getWebSocketService();
        if (wsService) {
          wsService.broadcastMarketResolved(
            parsedEvent.market_id,
            parsedEvent.outcome,
            market.statement
          );
        }
      }

      console.log(
        "✅ Market resolved:",
        parsedEvent.market_id,
        "Outcome:",
        parsedEvent.outcome ? "YES" : "NO"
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
        console.log(`   ⏭️  Comment already indexed: ${parsedEvent.comment_id}`);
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

// Multi-outcome market event interfaces
interface MultiOutcomeMarketCreatedEvent {
  market_id: string;
  statement: string;
  outcomes: string[];
  outcome_count: number;
  liquidity_param: number;
}

interface MultiOutcomeSharesPurchasedEvent {
  market_id: string;
  buyer: string;
  outcome_index: number;
  shares: number;
  cost: number;
}

interface MultiOutcomeMarketResolvedEvent {
  market_id: string;
  winning_outcome_index: number;
}

// Multi-outcome market event handlers
export async function handleMultiOutcomeMarketCreatedEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  console.log(
    `🎯 [EVENT HANDLER] Processing ${events.length} MultiOutcome MarketCreated event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const handlerStart = Date.now();
    console.log(
      `\n[${i + 1}/${events.length}] Processing MultiOutcome MarketCreated event...`
    );
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);
    console.log(`   Timestamp: ${event.timestampMs}`);

    try {
      const parsedEvent = event.parsedJson as MultiOutcomeMarketCreatedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Statement: ${parsedEvent.statement.substring(0, 100)}${
          parsedEvent.statement.length > 100 ? "..." : ""
        }`
      );
      console.log(`   Outcomes: ${parsedEvent.outcomes.join(', ')}`);
      console.log(`   Outcome Count: ${parsedEvent.outcome_count}`);
      console.log(`   Liquidity Param: ${parsedEvent.liquidity_param}`);

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });

      if (existingMarket) {
        console.log(`   ⏭️  Market already indexed: ${parsedEvent.market_id}`);
        continue;
      }

      console.log("   📝 Creating multi-outcome market record...");
      const market = new Market({
        marketId: parsedEvent.market_id,
        statement: parsedEvent.statement,
        creator: event.sender || "",
        createdAt: parseInt(event.timestampMs || "0"),
        closeTime: 0, // Will be fetched from market object
        resolveTime: 0,
        walrusCid: "",
        liquidityParam: parsedEvent.liquidity_param,
        maxLoss: 0, // Multi-outcome uses liquidity_param differently
        isResolved: false,

        // Multi-outcome specific fields
        marketType: 'multi-outcome',
        outcomes: parsedEvent.outcomes,
        outcomeCount: parsedEvent.outcome_count,
      });

      // Fetch full market object to get remaining details
      console.log("   📥 Fetching market object from chain...");
      try {
        const fetchStart = Date.now();
        const marketObject = await client.getObject({
          id: parsedEvent.market_id,
          options: { showContent: true },
        });
        const fetchTime = Date.now() - fetchStart;
        console.log(`   ✅ Market object fetched in ${fetchTime}ms`);

        if (marketObject.data && "content" in marketObject.data) {
          const content = marketObject.data.content as any;
          const fields = content.fields;

          market.closeTime = parseInt(fields.close_time);
          market.resolveTime = parseInt(fields.resolve_time);
          market.walrusCid = fields.evidence_blob_id || "";
          console.log(
            `   Close Time: ${new Date(market.closeTime).toISOString()}`
          );
          console.log(
            `   Resolve Time: ${new Date(market.resolveTime).toISOString()}`
          );
          console.log(`   Evidence Blob ID: ${market.walrusCid}`);

          // Fetch category and privacy settings from Walrus evidence
          if (fields.evidence_blob_id) {
            console.log("   📥 Fetching metadata from Walrus evidence...");
            try {
              const metadataStart = Date.now();

              // Fetch category
              const category = await getMarketCategory(fields.evidence_blob_id);
              if (category) {
                market.category = category;
              }

              // Fetch privacy settings
              const privacySettings = await getMarketPrivacySettings(fields.evidence_blob_id);
              if (privacySettings.privacyMode) {
                market.privacyMode = privacySettings.privacyMode;
                market.sealEnabled = privacySettings.sealEnabled;
                market.nautilusEnabled = privacySettings.nautilusEnabled;
                market.anonymizeTraders = privacySettings.anonymizeTraders;
              }

              const metadataTime = Date.now() - metadataStart;
              console.log(
                `   ✅ Metadata fetched in ${metadataTime}ms - Category: ${category || 'other'}, Privacy: ${privacySettings.privacyMode || 'public'}`
              );
            } catch (error) {
              console.error("   ⚠️  Error fetching metadata from Walrus:");
              if (error instanceof Error) {
                console.error(`      Error message: ${error.message}`);
              }
            }
          }
        }
      } catch (error) {
        console.error(
          `   ❌ Error fetching market object ${parsedEvent.market_id}:`
        );
        if (error instanceof Error) {
          console.error(`      Error message: ${error.message}`);
        }
      }

      console.log("   💾 Saving market to database...");
      const saveStart = Date.now();
      await market.save();
      const saveTime = Date.now() - saveStart;
      console.log(`   ✅ Market saved in ${saveTime}ms`);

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
        `✅ [EVENT HANDLER] Multi-outcome market created: ${parsedEvent.market_id}`
      );
      console.log(`   Total processing time: ${totalTime}ms`);
    } catch (error) {
      const totalTime = Date.now() - handlerStart;
      console.error(`❌ [EVENT HANDLER] Error handling MultiOutcome MarketCreated event:`);
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      }
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} MultiOutcome MarketCreated event(s)`
  );
}

export async function handleMultiOutcomeSharesPurchasedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `🎯 [EVENT HANDLER] Processing ${events.length} MultiOutcome SharesPurchased event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as MultiOutcomeSharesPurchasedEvent;

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      if (existingTrade) {
        console.log(`⏭️  Trade already indexed: ${event.id.txDigest}`);
        continue;
      }

      // Create trade record - use outcomeIndex as side indicator
      const timestamp = parseInt(event.timestampMs || "0");
      await new Trade({
        marketId: parsedEvent.market_id,
        trader: parsedEvent.buyer,
        side: parsedEvent.outcome_index > 0, // Use outcome index as side
        quantity: parsedEvent.shares,
        cost: parsedEvent.cost,
        timestamp,
        txDigest: event.id.txDigest,
      }).save();

      console.log(
        `   ✅ Multi-outcome trade recorded: Market ${parsedEvent.market_id}, Outcome ${parsedEvent.outcome_index}, Shares ${parsedEvent.shares}`
      );

      // Update market stats
      await updateMarketStats(
        parsedEvent.market_id,
        parsedEvent.buyer,
        parsedEvent.outcome_index > 0,
        parsedEvent.cost,
        timestamp
      );

      // Update user stats
      await updateUserStatsOnTrade(
        parsedEvent.buyer,
        parsedEvent.market_id,
        parsedEvent.cost
      );

      // Broadcast trade via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        const market = await Market.findOne({ marketId: parsedEvent.market_id });
        const statement = market?.statement || "Unknown market";
        wsService.broadcastTrade(
          parsedEvent.market_id,
          parsedEvent.buyer,
          parsedEvent.outcome_index > 0 ? "yes" : "no",
          parsedEvent.cost,
          0, // No probability for multi-outcome markets
          statement
        );
      }
    } catch (error) {
      console.error("Error handling MultiOutcome SharesPurchased event:", error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} MultiOutcome SharesPurchased event(s)`
  );
}

export async function handleMultiOutcomeMarketResolvedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `🎯 [EVENT HANDLER] Processing ${events.length} MultiOutcome MarketResolved event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as MultiOutcomeMarketResolvedEvent;

      // Update market as resolved
      await Market.updateOne(
        { marketId: parsedEvent.market_id },
        {
          isResolved: true,
          winningOutcomeIndex: parsedEvent.winning_outcome_index,
        }
      );

      console.log(
        `   ✅ Multi-outcome market resolved: ${parsedEvent.market_id}, Winning outcome: ${parsedEvent.winning_outcome_index}`
      );

      // Broadcast resolution via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        const market = await Market.findOne({ marketId: parsedEvent.market_id });
        const statement = market?.statement || "Unknown market";
        wsService.broadcastMarketResolved(
          parsedEvent.market_id,
          false, // Multi-outcome markets don't have a single boolean outcome
          statement
        );
      }
    } catch (error) {
      console.error("Error handling MultiOutcome MarketResolved event:", error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} MultiOutcome MarketResolved event(s)`
  );
}

// Yielding market event interfaces
interface YieldingMarketCreatedEvent {
  market_id: string;
  statement: string;
  close_time: number;
  yield_enabled: boolean;
}

interface YieldingSharesPurchasedEvent {
  market_id: string;
  buyer: string;
  side: boolean;
  shares: number;
  cost: number;
  deposited_to_vault: number;
}

interface YieldingMarketResolvedEvent {
  market_id: string;
  outcome: boolean;
  total_yield_distributed: number;
}

interface WinningsRedeemedEvent {
  market_id: string;
  user: string;
  market_payout: number;
  yield_payout: number;
  total_received: number;
}

interface YieldRedeemedEvent {
  market_id: string;
  user: string;
  yield_amount: number;
}

// Yielding market event handlers
export async function handleYieldingMarketCreatedEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} Yielding MarketCreated event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const handlerStart = Date.now();
    console.log(
      `\n[${i + 1}/${events.length}] Processing Yielding MarketCreated event...`
    );
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);
    console.log(`   Timestamp: ${event.timestampMs}`);

    try {
      const parsedEvent = event.parsedJson as YieldingMarketCreatedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Statement: ${parsedEvent.statement.substring(0, 100)}${
          parsedEvent.statement.length > 100 ? "..." : ""
        }`
      );
      console.log(`   Yield Enabled: ${parsedEvent.yield_enabled}`);

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });

      if (existingMarket) {
        console.log(`   ⏭️  Market already indexed: ${parsedEvent.market_id}`);
        continue;
      }

      console.log("   📝 Creating yielding market record...");
      const market = new Market({
        marketId: parsedEvent.market_id,
        statement: parsedEvent.statement,
        creator: event.sender || "",
        createdAt: parseInt(event.timestampMs || "0"),
        closeTime: parsedEvent.close_time,
        resolveTime: 0, // Will be fetched from market object
        walrusCid: "",
        liquidityParam: 0, // Will be fetched from market object
        maxLoss: 0,
        isResolved: false,

        // Yielding market specific fields
        marketType: 'yielding',
        yieldEnabled: true,
      });

      // Fetch full market object to get remaining details
      console.log("   📥 Fetching market object from chain...");
      try {
        const fetchStart = Date.now();
        const marketObject = await client.getObject({
          id: parsedEvent.market_id,
          options: { showContent: true },
        });
        const fetchTime = Date.now() - fetchStart;
        console.log(`   ✅ Market object fetched in ${fetchTime}ms`);

        if (marketObject.data && "content" in marketObject.data) {
          const content = marketObject.data.content as any;
          const fields = content.fields;

          market.resolveTime = parseInt(fields.resolve_time);
          market.liquidityParam = parseInt(fields.liquidity_param || "0");
          console.log(
            `   Close Time: ${new Date(market.closeTime).toISOString()}`
          );
          console.log(
            `   Resolve Time: ${new Date(market.resolveTime).toISOString()}`
          );
          console.log(`   Liquidity Param: ${market.liquidityParam}`);

          // Calculate market duration in days
          const durationMs = market.closeTime - market.createdAt;
          const durationDays = Math.floor(durationMs / (24 * 60 * 60 * 1000));
          market.duration = durationDays;
          console.log(`   Duration: ${durationDays} days`);
        }
      } catch (error) {
        console.error(
          `   ❌ Error fetching market object ${parsedEvent.market_id}:`
        );
        if (error instanceof Error) {
          console.error(`      Error message: ${error.message}`);
        }
      }

      console.log("   💾 Saving market to database...");
      const saveStart = Date.now();
      await market.save();
      const saveTime = Date.now() - saveStart;
      console.log(`   ✅ Market saved in ${saveTime}ms`);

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
        `✅ [EVENT HANDLER] Yielding market created: ${parsedEvent.market_id}`
      );
      console.log(`   Total processing time: ${totalTime}ms`);
    } catch (error) {
      const totalTime = Date.now() - handlerStart;
      console.error(`❌ [EVENT HANDLER] Error handling Yielding MarketCreated event:`);
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      }
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} Yielding MarketCreated event(s)`
  );
}

export async function handleYieldingSharesPurchasedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} Yielding SharesPurchased event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as YieldingSharesPurchasedEvent;

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      if (existingTrade) {
        console.log(`⏭️  Trade already indexed: ${event.id.txDigest}`);
        continue;
      }

      // Create trade record
      const timestamp = parseInt(event.timestampMs || "0");
      await new Trade({
        marketId: parsedEvent.market_id,
        trader: parsedEvent.buyer,
        side: parsedEvent.side,
        quantity: parsedEvent.shares,
        cost: parsedEvent.cost,
        timestamp,
        txDigest: event.id.txDigest,
      }).save();

      console.log(
        `   ✅ Yielding market trade recorded: ${parsedEvent.side ? "YES" : "NO"}, Shares: ${parsedEvent.shares}, Deposited to vault: ${parsedEvent.deposited_to_vault}`
      );

      // Update market stats
      await updateMarketStats(
        parsedEvent.market_id,
        parsedEvent.buyer,
        parsedEvent.side,
        parsedEvent.cost,
        timestamp
      );

      // Update user stats
      await updateUserStatsOnTrade(
        parsedEvent.buyer,
        parsedEvent.market_id,
        parsedEvent.cost
      );

      // Broadcast trade via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        const market = await Market.findOne({ marketId: parsedEvent.market_id });
        const statement = market?.statement || "Unknown market";

        wsService.broadcastTrade(
          parsedEvent.market_id,
          parsedEvent.buyer,
          parsedEvent.side ? "yes" : "no",
          parsedEvent.cost,
          0, // No probability for yielding markets
          statement
        );
      }
    } catch (error) {
      console.error("Error handling Yielding SharesPurchased event:", error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} Yielding SharesPurchased event(s)`
  );
}

export async function handleYieldingMarketResolvedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} Yielding MarketResolved event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as YieldingMarketResolvedEvent;

      // Update market as resolved
      const market = await Market.findOneAndUpdate(
        { marketId: parsedEvent.market_id },
        {
          isResolved: true,
          outcome: parsedEvent.outcome,
          totalYieldDistributed: parsedEvent.total_yield_distributed,
        },
        { new: true }
      );

      console.log(
        `   ✅ Yielding market resolved: ${parsedEvent.market_id}, Outcome: ${parsedEvent.outcome ? "YES" : "NO"}, Yield distributed: ${parsedEvent.total_yield_distributed}`
      );

      // Broadcast resolution via WebSocket
      if (market) {
        const wsService = getWebSocketService();
        if (wsService) {
          wsService.broadcastMarketResolved(
            parsedEvent.market_id,
            parsedEvent.outcome,
            market.statement
          );
        }
      }
    } catch (error) {
      console.error("Error handling Yielding MarketResolved event:", error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} Yielding MarketResolved event(s)`
  );
}

export async function handleWinningsRedeemedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} WinningsRedeemed event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as WinningsRedeemedEvent;

      console.log(
        `   ✅ Winnings redeemed: User ${parsedEvent.user}, Market payout: ${parsedEvent.market_payout}, Yield payout: ${parsedEvent.yield_payout}, Total: ${parsedEvent.total_received}`
      );

      // Broadcast redemption via WebSocket
      // const wsService = getWebSocketService();
      // if (wsService) {
      //   wsService.broadcast({
      //     type: 'winnings_redeemed',
      //     marketId: parsedEvent.market_id,
      //     user: parsedEvent.user,
      //     marketPayout: parsedEvent.market_payout,
      //     yieldPayout: parsedEvent.yield_payout,
      //     totalReceived: parsedEvent.total_received,
      //   });
      // }
    } catch (error) {
      console.error("Error handling WinningsRedeemed event:", error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} WinningsRedeemed event(s)`
  );
}

export async function handleYieldRedeemedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  console.log(
    `💰 [EVENT HANDLER] Processing ${events.length} YieldRedeemed event(s)...`
  );

  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as YieldRedeemedEvent;

      console.log(
        `   ✅ Yield redeemed (consolation): User ${parsedEvent.user}, Yield: ${parsedEvent.yield_amount}`
      );

      // Broadcast yield redemption via WebSocket
      // const wsService = getWebSocketService();
      // if (wsService) {
      //   wsService.broadcast({
      //     type: 'yield_redeemed',
      //     marketId: parsedEvent.market_id,
      //     user: parsedEvent.user,
      //     yieldAmount: parsedEvent.yield_amount,
      //   });
      // }
    } catch (error) {
      console.error("Error handling YieldRedeemed event:", error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} YieldRedeemed event(s)`
  );
}

// ========== Sealed Market Event Handlers ==========

interface SealedMarketCreatedEvent {
  market_id: string;
  statement: string;
  liquidity_param: number;
  max_loss: number;
  key_server_count: number;
  threshold: number;
}

interface SealedTradeExecutedEvent {
  market_id: string;
  new_yes_probability: number;
  total_volume: number;
  timestamp: number;
}

interface SealedMarketResolvedEvent {
  market_id: string;
  outcome: boolean;
  final_yes_probability: number;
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
    console.log(`\n[${i + 1}/${events.length}] Processing SealedMarketCreated event...`);
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);

    try {
      const parsedEvent = event.parsedJson as SealedMarketCreatedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(`   Statement: ${parsedEvent.statement.substring(0, 100)}...`);
      console.log(`   Threshold: ${parsedEvent.threshold}/${parsedEvent.key_server_count}`);

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });

      if (existingMarket) {
        console.log(`   ⏭️  Sealed market already indexed: ${parsedEvent.market_id}`);
        continue;
      }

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
        maxLoss: parsedEvent.max_loss,
        isResolved: false,
        privacyMode: 'private',
        sealEnabled: true,
        sealThreshold: parsedEvent.threshold,
      });

      // Fetch full market object to get remaining details
      try {
        const marketObject = await client.getObject({
          id: parsedEvent.market_id,
          options: { showContent: true },
        });

        if (marketObject.data?.content && marketObject.data.content.dataType === "moveObject") {
          const fields = marketObject.data.content.fields as any;

          market.closeTime = parseInt(fields.close_time || "0");
          market.resolveTime = parseInt(fields.resolve_time || "0");
          market.walrusCid = fields.walrus_cid || "";

          // Extract SEAL configuration
          if (fields.key_servers) {
            market.keyServers = fields.key_servers;
          }
          if (fields.public_keys) {
            market.publicKeys = fields.public_keys;
          }

          // Fetch Walrus metadata for category and privacy settings
          if (market.walrusCid) {
            try {
              const category = await getMarketCategory(market.walrusCid);
              market.category = category;

              const privacySettings = await getMarketPrivacySettings(market.walrusCid);
              if (privacySettings) {
                market.privacyMode = privacySettings.mode || 'private';
                market.sealEnabled = privacySettings.sealEnabled || true;
                market.nautilusEnabled = privacySettings.nautilusEnabled || false;
                market.anonymizeTraders = privacySettings.anonymizeTraders || true;
              }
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
      ws.broadcastMarketUpdate(parsedEvent.market_id);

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
  client: SuiClient
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} SealedTradeExecuted event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    console.log(`\n[${i + 1}/${events.length}] Processing SealedTradeExecuted event...`);

    try {
      const parsedEvent = event.parsedJson as SealedTradeExecutedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(`   New Probability: ${parsedEvent.new_yes_probability / 100}%`);
      console.log(`   Volume: ${parsedEvent.total_volume / 1_000_000_000} SUI`);

      // Find market
      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
        console.log(`   ⚠️  Market not found: ${parsedEvent.market_id}`);
        continue;
      }

      // Update market probability (ONLY aggregate data, no individual trade details)
      market.currentProbability = parsedEvent.new_yes_probability / 100; // Convert from basis points
      market.totalVolume = (market.totalVolume || 0) + parsedEvent.total_volume;

      // Fetch latest q_yes and q_no from chain
      try {
        const marketObject = await client.getObject({
          id: parsedEvent.market_id,
          options: { showContent: true },
        });

        if (marketObject.data?.content && marketObject.data.content.dataType === "moveObject") {
          const fields = marketObject.data.content.fields as any;
          market.qYes = parseInt(fields.q_yes || "0");
          market.qNo = parseInt(fields.q_no || "0");
        }
      } catch (error) {
        console.log(`   ⚠️  Could not fetch market state: ${error}`);
      }

      await market.save();

      // Save probability snapshot
      const snapshot = new ProbabilitySnapshot({
        marketId: parsedEvent.market_id,
        probability: market.currentProbability,
        timestamp: new Date(parsedEvent.timestamp),
      });
      await snapshot.save();

      console.log(`   ✅ Sealed trade processed for market: ${parsedEvent.market_id}`);

      // Broadcast via WebSocket (only probability change, no trader data)
      const ws = getWebSocketService();
      ws.broadcastMarketUpdate(parsedEvent.market_id);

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
    console.log(`\n[${i + 1}/${events.length}] Processing SealedMarketResolved event...`);

    try {
      const parsedEvent = event.parsedJson as SealedMarketResolvedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(`   Outcome: ${parsedEvent.outcome ? 'YES' : 'NO'}`);

      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
        console.log(`   ⚠️  Market not found: ${parsedEvent.market_id}`);
        continue;
      }

      market.isResolved = true;
      market.outcome = parsedEvent.outcome;
      market.finalProbability = parsedEvent.final_yes_probability / 100;

      await market.save();

      console.log(`   ✅ Sealed market resolved: ${parsedEvent.market_id}`);

      // Update market stats
      await updateMarketStats(market);

      // Broadcast via WebSocket
      const ws = getWebSocketService();
      ws.broadcastMarketUpdate(parsedEvent.market_id);

    } catch (error) {
      console.error(`   ❌ Error processing SealedMarketResolved event:`, error);
    }
  }

  console.log(
    `✅ [EVENT HANDLER] Finished processing ${events.length} SealedMarketResolved event(s)`
  );
}
