import { SuiEvent, SuiClient } from "@mysten/sui/client";
import Market from "../models/Market";
import Trade from "../models/Trade";
import ProbabilitySnapshot from "../models/ProbabilitySnapshot";
import Comment from "../models/Comment";
import { Position } from "../models/Position";
import { getWebSocketService } from "./WebSocketService";
import { getMarketEvidence } from "../lib/walrus";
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
  outcome_probabilities?: number[]; // All outcome probabilities in basis points
}

interface SharesSoldEvent {
  market_id: string;
  seller: string;
  outcome_index: number;
  quantity: number;
  refund: number;
  fee: number;
  new_probability: number;
  outcome_probabilities?: number[]; // All outcome probabilities in basis points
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
  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    try {
      const parsedEvent = event.parsedJson as MarketCreatedEvent;

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });

      if (existingMarket) {
        continue;
      }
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
      let marketObjectFetched = false;
      const maxRetries = 3;
      const retryDelay = 1000; // 1 second

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const marketObject = await client.getObject({
            id: parsedEvent.market_id,
            options: { showContent: true },
          });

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

              // Fetch category and media data from Walrus evidence
              if (fields.walrus_cid) {
                try {
                  const evidence = await getMarketEvidence(fields.walrus_cid);
                  if (evidence) {
                    // Extract category
                    if (evidence.category) {
                      market.category = evidence.category;
                    }
                    // Extract media blob IDs if this is a media verification market
                    if (
                      evidence.marketType === "MEDIA_VERIFICATION" ||
                      evidence.marketType === "MULTI_OUTCOME_MEDIA"
                    ) {
                      if (evidence.mediaBlobId) {
                        market.mediaBlobId = evidence.mediaBlobId;
                      }
                      if (evidence.metadataBlobId) {
                        market.metadataBlobId = evidence.metadataBlobId;
                      }
                      if (evidence.mediaType) {
                        market.mediaType = evidence.mediaType;
                      }
                    }
                  }
                } catch (error) {
                  console.error("⚠️  Error fetching evidence from Walrus:");
                  if (error instanceof Error) {
                    console.error(`   Error: ${error.message}`);
                  }
                }
              }
              break; // Success, exit retry loop
            } else {
              if (attempt === maxRetries) {
                console.error(
                  `❌ Market object missing required fields after ${maxRetries} attempts`
                );
              }
              if (attempt < maxRetries) {
                await new Promise((resolve) => setTimeout(resolve, retryDelay));
              }
            }
          } else {
            if (attempt === maxRetries) {
              console.error(
                `❌ Market object data structure unexpected after ${maxRetries} attempts`
              );
            }
            if (attempt < maxRetries) {
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
            }
          }
        } catch (error) {
          if (attempt === maxRetries) {
            console.error(
              `❌ Error fetching market object ${parsedEvent.market_id} after ${maxRetries} attempts:`
            );
            if (error instanceof Error) {
              console.error(`   Error: ${error.message}`);
              console.error(`   Stack: ${error.stack}`);
            } else {
              console.error(`   Error: ${JSON.stringify(error)}`);
            }
          }
          if (attempt < maxRetries) {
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
      } else {
        market.marketType = "binary";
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

      try {
        await market.save();
      } catch (saveError) {
        console.error(`❌ Error saving market to database:`);
        if (saveError instanceof Error) {
          console.error(`   Error: ${saveError.message}`);
          console.error(`   Stack: ${saveError.stack}`);
        } else {
          console.error(`   Error: ${JSON.stringify(saveError)}`);
        }
        throw saveError; // Re-throw to be caught by outer try-catch
      }

      // Create initial probability snapshot
      const initialSnapshotData: any = {
        marketId: parsedEvent.market_id,
        timestamp: parseInt(event.timestampMs || "0"),
      };

      const outcomeCount =
        typeof parsedEvent.outcome_count === "string"
          ? parseInt(parsedEvent.outcome_count)
          : parsedEvent.outcome_count;

      if (outcomeCount > 2) {
        // Multi-outcome market: equal probability for all outcomes (1/N each)
        initialSnapshotData.outcomeCount = outcomeCount;
        const equalProb = Math.round(10000 / outcomeCount);
        const probArray = Array(outcomeCount).fill(equalProb);
        const sharesArray = Array(outcomeCount).fill(0);

        console.log(`🎯 Creating initial snapshot for multi-outcome market:`, {
          marketId: parsedEvent.market_id,
          outcomeCount,
          outcomeCountType: typeof outcomeCount,
          outcomeCountRaw: parsedEvent.outcome_count,
          equalProb,
          probArray,
          probArrayLength: probArray.length,
          sharesArray,
          sharesArrayLength: sharesArray.length,
        });

        initialSnapshotData.outcomeProbabilities = probArray;
        initialSnapshotData.outcomeShares = sharesArray;
      } else {
        // Binary market: 50/50
        initialSnapshotData.probabilityYes = 5000;
        initialSnapshotData.qYes = 0;
        initialSnapshotData.qNo = 0;
      }

      console.log(
        `💾 Saving initial probability snapshot:`,
        initialSnapshotData
      );
      const savedSnapshot = await new ProbabilitySnapshot(
        initialSnapshotData
      ).save();
      console.log(`✅ Saved snapshot:`, {
        id: savedSnapshot._id,
        outcomeCount: savedSnapshot.outcomeCount,
        outcomeProbabilities: savedSnapshot.outcomeProbabilities,
        outcomeProbabilitiesLength: savedSnapshot.outcomeProbabilities?.length,
        outcomeShares: savedSnapshot.outcomeShares,
        outcomeSharesLength: savedSnapshot.outcomeShares?.length,
      });

      // Broadcast market creation via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        wsService.broadcastMarketCreated(
          parsedEvent.market_id,
          parsedEvent.statement,
          event.sender || ""
        );
      }
    } catch (error) {
      console.error(`❌ Error handling MarketCreated event:`);
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
        console.error(`   Stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleSharesPurchasedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    try {
      if (!event.parsedJson) {
        console.error(`❌ Event has no parsedJson field`);
        continue;
      }

      const parsedEvent = event.parsedJson as SharesPurchasedEvent;

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });

      if (existingTrade) {
        continue;
      }

      // Create trade record
      const timestamp = parseInt(event.timestampMs || "0");

      // Convert string values to numbers if needed
      const buyOutcomeIndex =
        typeof parsedEvent.outcome_index === "string"
          ? parseInt(parsedEvent.outcome_index)
          : parsedEvent.outcome_index;

      console.log(
        `📊 Processing SharesPurchased event: buyer=${parsedEvent.buyer}, market=${parsedEvent.market_id}, outcome_index=${buyOutcomeIndex}, quantity=${parsedEvent.quantity}`
      );

      const tradeData = {
        marketId: parsedEvent.market_id,
        trader: parsedEvent.buyer,
        outcomeIndex: buyOutcomeIndex,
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

      await new Trade(tradeData).save();

      // Update Position record - add shares for the purchased outcome
      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (market) {
        // Determine position label for binary vs multi-outcome markets
        let positionSide: string;
        if (market.outcomeCount && market.outcomeCount > 2) {
          // Multi-outcome market: use outcome name or index
          positionSide =
            market.outcomes && market.outcomes[buyOutcomeIndex]
              ? market.outcomes[buyOutcomeIndex]
              : `Outcome ${buyOutcomeIndex}`;
        } else {
          // Binary market: use YES/NO
          positionSide = buyOutcomeIndex === 0 ? "YES" : "NO";
        }

        console.log(
          `📍 Buy position side calculation: outcome_index=${buyOutcomeIndex} => side=${positionSide}`
        );

        // Parse quantity and cost from event (these are in MIST)
        const quantityMist =
          typeof parsedEvent.quantity === "string"
            ? parseInt(parsedEvent.quantity)
            : parsedEvent.quantity;
        const costMist =
          typeof parsedEvent.cost === "string"
            ? parseInt(parsedEvent.cost)
            : parsedEvent.cost;

        // Convert from MIST to SUI for Position model storage
        const quantity = quantityMist / 1_000_000_000;
        const cost = costMist / 1_000_000_000;

        const existingPosition = await Position.findOne({
          trader: parsedEvent.buyer,
          marketId: parsedEvent.market_id,
          position: positionSide,
          outcomeIndex:
            market.outcomeCount && market.outcomeCount > 2
              ? buyOutcomeIndex
              : undefined,
        });

        if (existingPosition) {
          console.log(
            `📍 Found existing position for buy: shares=${existingPosition.shares}, cost=${existingPosition.totalCost}`
          );
          // Update existing position: add shares and cost
          const newShares = existingPosition.shares + quantity;
          const newTotalCost = existingPosition.totalCost + cost;
          const newAvgEntryPrice = newTotalCost / newShares;

          existingPosition.shares = newShares;
          existingPosition.totalCost = newTotalCost;
          existingPosition.avgEntryPrice = newAvgEntryPrice;
          existingPosition.lastUpdated = new Date(timestamp);

          // Update market status
          const now = Date.now();
          const isActive = !market.isResolved && now < market.closeTime;
          existingPosition.marketStatus = market.isResolved
            ? "resolved"
            : isActive
            ? "active"
            : "closed";

          await existingPosition.save();
          console.log(
            `💾 Updated existing position: newShares=${newShares}, newCost=${newTotalCost}`
          );
        } else {
          // Create new position
          console.log(
            `🆕 Creating new position: buyer=${parsedEvent.buyer}, market=${parsedEvent.market_id}, side=${positionSide}, quantity=${quantity}`
          );
          const now = Date.now();
          const isActive = !market.isResolved && now < market.closeTime;
          const avgEntryPrice = cost / quantity;

          const newPosData: any = {
            trader: parsedEvent.buyer,
            marketId: parsedEvent.market_id,
            statement: market.statement || "",
            category: market.category || "",
            position: positionSide,
            shares: quantity,
            totalCost: cost,
            avgEntryPrice: avgEntryPrice,
            currentPrice: 0, // Will be updated when position is fetched
            unrealizedPnL: 0, // Will be updated when position is fetched
            marketStatus: market.isResolved
              ? "resolved"
              : isActive
              ? "active"
              : "closed",
            lastUpdated: new Date(timestamp),
          };

          // Add outcomeIndex for multi-outcome markets
          if (market.outcomeCount && market.outcomeCount > 2) {
            newPosData.outcomeIndex = buyOutcomeIndex;
          }

          const newPos = await Position.create(newPosData);
          console.log(
            `✅ Created new position: id=${newPos._id}, shares=${quantity}`
          );
        }
      }

      // Update analytics
      try {
        await updateMarketStats(
          parsedEvent.market_id,
          parsedEvent.buyer,
          typeof parsedEvent.outcome_index === "string"
            ? parseInt(parsedEvent.outcome_index)
            : parsedEvent.outcome_index,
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
      } catch (analyticsError) {
        console.error(`❌ Analytics update failed:`);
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
      // Note: qYes and qNo are set to 0 as outcome_shares VecMap extraction requires parsing
      const qYes = 0;
      const qNo = 0;
      const probValue =
        typeof parsedEvent.new_probability === "string"
          ? parseInt(parsedEvent.new_probability)
          : parsedEvent.new_probability;

      const outcomeIndex =
        typeof parsedEvent.outcome_index === "string"
          ? parseInt(parsedEvent.outcome_index)
          : parsedEvent.outcome_index;

      let probabilityYes: number | null = null; // For binary markets or broadcast
      try {
        // Fetch market to check if it's binary or multi-outcome
        const market = await Market.findOne({
          marketId: parsedEvent.market_id,
        });

        const snapshotData: any = {
          marketId: parsedEvent.market_id,
          timestamp: parseInt(event.timestampMs || "0"),
        };

        if (market && market.outcomeCount && market.outcomeCount > 2) {
          // Multi-outcome market: store probabilities for all outcomes
          const marketOutcomeCount =
            typeof market.outcomeCount === "string"
              ? parseInt(market.outcomeCount)
              : market.outcomeCount;
          snapshotData.outcomeCount = marketOutcomeCount;
          snapshotData.outcomeShares = Array(marketOutcomeCount).fill(0);

          // Use outcome_probabilities from event if available (new contract version)
          // Sui events may serialize vectors/arrays, so we need to handle different formats
          let outcomeProbs: number[] | undefined = undefined;

          console.log(
            `📊 [BUY] Multi-outcome market ${parsedEvent.market_id}: parsing outcome_probabilities`,
            {
              raw: parsedEvent.outcome_probabilities,
              type: typeof parsedEvent.outcome_probabilities,
              isArray: Array.isArray(parsedEvent.outcome_probabilities),
            }
          );

          if (parsedEvent.outcome_probabilities) {
            if (Array.isArray(parsedEvent.outcome_probabilities)) {
              // Convert string numbers to actual numbers if needed
              outcomeProbs = parsedEvent.outcome_probabilities.map((p: any) =>
                typeof p === "string" ? parseInt(p, 10) : p
              );
              console.log(
                `✅ [BUY] Parsed outcome_probabilities from array:`,
                outcomeProbs
              );
            } else if (typeof parsedEvent.outcome_probabilities === "string") {
              // Try to parse as JSON if it's a string
              try {
                const parsed = JSON.parse(parsedEvent.outcome_probabilities);
                if (Array.isArray(parsed)) {
                  outcomeProbs = parsed.map((p: any) =>
                    typeof p === "string" ? parseInt(p, 10) : p
                  );
                  console.log(
                    `✅ [BUY] Parsed outcome_probabilities from JSON string:`,
                    outcomeProbs
                  );
                }
              } catch (e) {
                console.warn(
                  `⚠️  Failed to parse outcome_probabilities as JSON: ${e}`
                );
              }
            }
          }

          if (
            outcomeProbs &&
            Array.isArray(outcomeProbs) &&
            outcomeProbs.length === marketOutcomeCount
          ) {
            // Validate probabilities sum to approximately 10000 (relaxed tolerance for LMSR rounding)
            const sum = outcomeProbs.reduce((a: number, b: number) => a + b, 0);
            if (sum >= 9500 && sum <= 10500) {
              snapshotData.outcomeProbabilities = outcomeProbs;
            } else {
              console.warn(
                `⚠️  Invalid outcome_probabilities sum (${sum}), falling back to equal distribution`
              );
              // Fallback to equal distribution
              const equalProb = Math.round(10000 / marketOutcomeCount);
              snapshotData.outcomeProbabilities =
                Array(marketOutcomeCount).fill(equalProb);
              snapshotData.outcomeProbabilities[outcomeIndex] = probValue;
            }
          } else {
            // Fallback for old contract version: use equal distribution + traded outcome
            console.warn(
              `⚠️  No valid outcome_probabilities in event (got: ${JSON.stringify(
                parsedEvent.outcome_probabilities
              )}), using fallback (equal distribution + traded outcome)`
            );

            // Calculate remaining probability to distribute among other outcomes
            // Ensure probValue is within valid range [0, 10000]
            const validProbValue = Math.max(0, Math.min(10000, probValue));
            const remainingProb = 10000 - validProbValue;
            const otherOutcomesCount = marketOutcomeCount - 1;

            if (otherOutcomesCount > 0) {
              const equalShare = Math.floor(remainingProb / otherOutcomesCount);
              const remainder = remainingProb % otherOutcomesCount;

              snapshotData.outcomeProbabilities =
                Array(marketOutcomeCount).fill(0);

              // Distribute probability
              let distributedCount = 0;
              for (let j = 0; j < marketOutcomeCount; j++) {
                if (j === outcomeIndex) {
                  snapshotData.outcomeProbabilities[j] = validProbValue;
                } else {
                  // Add extra 1 basis point to first few outcomes to handle remainder
                  const extra = distributedCount < remainder ? 1 : 0;
                  snapshotData.outcomeProbabilities[j] = equalShare + extra;
                  distributedCount++;
                }
              }
            } else {
              // Should not happen for multi-outcome (count > 2), but handle safely
              snapshotData.outcomeProbabilities =
                Array(marketOutcomeCount).fill(0);
              snapshotData.outcomeProbabilities[outcomeIndex] = 10000;
            }
          }
          // For multi-outcome, use the traded outcome's probability for broadcasts
          probabilityYes = probValue;
        } else {
          // Binary market: store YES/NO probabilities (backward compatible)
          if (outcomeIndex === 0) {
            // Trading YES, new_probability is YES probability
            probabilityYes = probValue;
          } else if (outcomeIndex === 1) {
            // Trading NO, new_probability is NO probability, so YES = 10000 - probValue
            probabilityYes = 10000 - probValue;
          } else {
            // Unexpected outcome index for binary market
            console.warn(
              `   ⚠️  Unexpected outcome_index ${outcomeIndex} for binary market, using probValue as-is`
            );
            probabilityYes = probValue;
          }

          // Validate probabilityYes is in valid range [0, 10000]
          if (probabilityYes < 0 || probabilityYes > 10000) {
            console.error(
              `❌ Calculated probabilityYes (${probabilityYes}) is out of range [0, 10000]. Using clamped value.`
            );
            probabilityYes = Math.max(0, Math.min(10000, probabilityYes));
          }

          snapshotData.probabilityYes = probabilityYes;
          snapshotData.qYes = qYes;
          snapshotData.qNo = qNo;
        }

        await new ProbabilitySnapshot(snapshotData).save();
      } catch (snapshotError) {
        console.error(`❌ Probability snapshot creation failed:`);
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
      if (wsService && probabilityYes !== null) {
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
          probabilityYes,
          statement
        );

        wsService.broadcastProbabilityUpdate(
          parsedEvent.market_id,
          probabilityYes,
          qYes,
          qNo
        );
      }
    } catch (error) {
      console.error(`❌ Error handling SharesPurchased event:`);
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
        console.error(`   Stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      // Continue processing other events even if one fails
    }
  }
}

export async function handleSharesSoldEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as SharesSoldEvent;

      console.log(
        `📊 Processing SharesSold event: seller=${parsedEvent.seller}, market=${parsedEvent.market_id}, outcome_index=${parsedEvent.outcome_index}, quantity=${parsedEvent.quantity}`
      );

      // Check if trade already exists
      const existingTrade = await Trade.findOne({
        marketId: parsedEvent.market_id,
        txDigest: event.id.txDigest,
      });
      if (existingTrade) {
        console.log(
          `⏭️  Trade already exists for txDigest=${event.id.txDigest}`
        );
        continue;
      }

      // Create trade record for sell
      const timestamp = parseInt(event.timestampMs || "0");
      const newTrade = await new Trade({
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

      console.log(
        `✅ Created trade record: id=${newTrade._id}, quantity=${parsedEvent.quantity}`
      );

      // Update Position record - decrease shares for the sold outcome
      const sellOutcomeIndex =
        typeof parsedEvent.outcome_index === "string"
          ? parseInt(parsedEvent.outcome_index)
          : parsedEvent.outcome_index;

      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (market) {
        // Determine position label for binary vs multi-outcome markets
        let positionSide: string;
        if (market.outcomeCount && market.outcomeCount > 2) {
          // Multi-outcome market: use outcome name or index
          positionSide =
            market.outcomes && market.outcomes[sellOutcomeIndex]
              ? market.outcomes[sellOutcomeIndex]
              : `Outcome ${sellOutcomeIndex}`;
        } else {
          // Binary market: use YES/NO
          positionSide = sellOutcomeIndex === 0 ? "YES" : "NO";
        }

        console.log(
          `📍 Sell position side calculation: outcome_index=${sellOutcomeIndex} => side=${positionSide}`
        );

        const existingPosition = await Position.findOne({
          trader: parsedEvent.seller,
          marketId: parsedEvent.market_id,
          position: positionSide,
          outcomeIndex:
            market.outcomeCount && market.outcomeCount > 2
              ? sellOutcomeIndex
              : undefined,
        });

        if (existingPosition) {
          console.log(
            `📍 Found position: shares=${existingPosition.shares}, totalCost=${existingPosition.totalCost}`
          );

          // Parse quantity from event (this is in MIST)
          const quantityMist =
            typeof parsedEvent.quantity === "string"
              ? parseInt(parsedEvent.quantity)
              : parsedEvent.quantity;

          // Convert from MIST to SUI for Position model calculations
          const quantity = quantityMist / 1_000_000_000;

          // Calculate new shares (subtract sold quantity)
          const newShares = Math.max(0, existingPosition.shares - quantity);

          console.log(
            `🔄 Calculating new position: oldShares=${existingPosition.shares}, quantity=${quantity}, newShares=${newShares}`
          );

          if (newShares > 0) {
            // Update position with reduced shares and cost
            // Using FIFO: reduce shares and cost proportionally
            const sharesRatio = Math.min(1, quantity / existingPosition.shares);
            existingPosition.shares = newShares;
            existingPosition.totalCost = Math.max(
              0,
              existingPosition.totalCost * (1 - sharesRatio)
            );
            existingPosition.avgEntryPrice =
              existingPosition.shares > 0
                ? existingPosition.totalCost / existingPosition.shares
                : 0;
            existingPosition.lastUpdated = new Date(timestamp);
            await existingPosition.save();
            console.log(
              `💾 Updated position: newShares=${newShares}, newTotalCost=${existingPosition.totalCost}`
            );
          } else {
            // Position fully closed, remove it
            const deleteResult = await Position.deleteOne({
              trader: parsedEvent.seller,
              marketId: parsedEvent.market_id,
              position: positionSide,
            });
            console.log(
              `🗑️  Deleted position (fully closed): deletedCount=${deleteResult.deletedCount}`
            );
          }
        } else {
          console.warn(
            `⚠️  Position not found for sell: ${parsedEvent.seller} on market ${parsedEvent.market_id} ${positionSide}`
          );
          console.log(
            `🔍 Searching for positions: trader=${parsedEvent.seller}, marketId=${parsedEvent.market_id}`
          );
          const allPositions = await Position.find({
            trader: parsedEvent.seller,
            marketId: parsedEvent.market_id,
          });
          console.log(
            `Found ${allPositions.length} positions for this trader/market`
          );
          allPositions.forEach((pos: any) => {
            console.log(
              `  - Position: side=${pos.position}, shares=${pos.shares}`
            );
          });
        }
      }

      // Update analytics
      await updateMarketStats(
        parsedEvent.market_id,
        parsedEvent.seller,
        typeof parsedEvent.outcome_index === "string"
          ? parseInt(parsedEvent.outcome_index)
          : parsedEvent.outcome_index,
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

      const outcomeIndex =
        typeof parsedEvent.outcome_index === "string"
          ? parseInt(parsedEvent.outcome_index)
          : parsedEvent.outcome_index;

      const probValue =
        typeof parsedEvent.new_probability === "string"
          ? parseInt(parsedEvent.new_probability)
          : parsedEvent.new_probability;

      let probabilityYes: number | null = null; // For broadcasts
      try {
        // Fetch market to check if it's binary or multi-outcome
        const marketForSnapshot = await Market.findOne({
          marketId: parsedEvent.market_id,
        });

        const snapshotData: any = {
          marketId: parsedEvent.market_id,
          timestamp: parseInt(event.timestampMs || "0"),
        };

        if (
          marketForSnapshot &&
          marketForSnapshot.outcomeCount &&
          marketForSnapshot.outcomeCount > 2
        ) {
          // Multi-outcome market: store probabilities for all outcomes
          const marketOutcomeCount =
            typeof marketForSnapshot.outcomeCount === "string"
              ? parseInt(marketForSnapshot.outcomeCount)
              : marketForSnapshot.outcomeCount;
          snapshotData.outcomeCount = marketOutcomeCount;
          snapshotData.outcomeShares = Array(marketOutcomeCount).fill(0);

          // Use outcome_probabilities from event if available (new contract version)
          // Sui events may serialize vectors/arrays, so we need to handle different formats
          let outcomeProbs: number[] | undefined = undefined;

          if (parsedEvent.outcome_probabilities) {
            if (Array.isArray(parsedEvent.outcome_probabilities)) {
              // Convert string numbers to actual numbers if needed
              outcomeProbs = parsedEvent.outcome_probabilities.map((p: any) =>
                typeof p === "string" ? parseInt(p, 10) : p
              );
            } else if (typeof parsedEvent.outcome_probabilities === "string") {
              // Try to parse as JSON if it's a string
              try {
                const parsed = JSON.parse(parsedEvent.outcome_probabilities);
                if (Array.isArray(parsed)) {
                  outcomeProbs = parsed.map((p: any) =>
                    typeof p === "string" ? parseInt(p, 10) : p
                  );
                }
              } catch (e) {
                console.warn(
                  `⚠️  Failed to parse outcome_probabilities as JSON: ${e}`
                );
              }
            }
          }

          if (
            outcomeProbs &&
            Array.isArray(outcomeProbs) &&
            outcomeProbs.length === marketOutcomeCount
          ) {
            // Validate probabilities sum to approximately 10000 (relaxed tolerance for LMSR rounding)
            const sum = outcomeProbs.reduce((a: number, b: number) => a + b, 0);
            if (sum >= 9500 && sum <= 10500) {
              snapshotData.outcomeProbabilities = outcomeProbs;
            } else {
              console.warn(
                `⚠️  Invalid outcome_probabilities sum (${sum}), falling back to equal distribution`
              );
              // Fallback to equal distribution
              const equalProb = Math.round(10000 / marketOutcomeCount);
              snapshotData.outcomeProbabilities =
                Array(marketOutcomeCount).fill(equalProb);
              snapshotData.outcomeProbabilities[outcomeIndex] = probValue;
            }
          } else {
            // Fallback for old contract version: use equal distribution + traded outcome
            console.warn(
              `⚠️  No valid outcome_probabilities in event (got: ${JSON.stringify(
                parsedEvent.outcome_probabilities
              )}), using fallback (equal distribution + traded outcome)`
            );
            const equalProb = Math.round(10000 / marketOutcomeCount);
            snapshotData.outcomeProbabilities =
              Array(marketOutcomeCount).fill(equalProb);
            snapshotData.outcomeProbabilities[outcomeIndex] = probValue;
          }
          // For multi-outcome, use the traded outcome's probability for broadcasts
          probabilityYes = probValue;
        } else {
          // Binary market: store YES/NO probabilities
          if (outcomeIndex === 0) {
            // Selling YES, new_probability is YES probability
            probabilityYes = probValue;
          } else if (outcomeIndex === 1) {
            // Selling NO, new_probability is NO probability, so YES = 10000 - NO
            probabilityYes = 10000 - probValue;
          } else {
            // Unexpected outcome index for binary market
            probabilityYes = probValue;
          }

          snapshotData.probabilityYes = probabilityYes;
          snapshotData.qYes = qYes;
          snapshotData.qNo = qNo;
        }

        await new ProbabilitySnapshot(snapshotData).save();
      } catch (snapshotError) {
        console.error(`❌ Probability snapshot creation failed in SharesSold:`);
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
      if (wsService && probabilityYes !== null) {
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
          probabilityYes,
          statement
        );

        wsService.broadcastProbabilityUpdate(
          parsedEvent.market_id,
          probabilityYes,
          qYes,
          qNo
        );
      }
    } catch (error) {
      console.error("❌ Error handling SharesSold event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleMarketResolvedEvents(
  events: SuiEvent[]
): Promise<void> {
  console.log(
    `📋 [EVENT HANDLER] Processing ${events.length} MarketResolved event(s)...`
  );

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    console.log(
      `\n[${i + 1}/${events.length}] Processing MarketResolved event...`
    );

    try {
      const parsedEvent = event.parsedJson as MarketResolvedEvent;
      console.log(`   Market ID: ${parsedEvent.market_id}`);
      console.log(
        `   Winning Outcome: ${parsedEvent.winning_outcome} (${parsedEvent.winning_outcome_name})`
      );
      console.log(
        `   Final Probability: ${
          parsedEvent.final_probability
        } basis points (${(parsedEvent.final_probability / 100).toFixed(2)}%)`
      );

      const market = await Market.findOneAndUpdate(
        { marketId: parsedEvent.market_id },
        {
          isResolved: true,
          winningOutcomeIndex: parsedEvent.winning_outcome,
          finalProbability: parsedEvent.final_probability, // Stored in basis points (0-10000)
        },
        { new: true }
      );

      if (!market) {
        console.warn(
          `   ⚠️  Market not found in database: ${parsedEvent.market_id}`
        );
        continue;
      }

      console.log(`   ✅ Market updated: ${market.statement}`);
      console.log(`      Is Resolved: ${market.isResolved}`);
      console.log(`      Winning Outcome Index: ${market.winningOutcomeIndex}`);
      console.log(
        `      Final Probability: ${market.finalProbability} basis points`
      );

      // Broadcast market resolution via WebSocket
      const wsService = getWebSocketService();
      if (wsService) {
        wsService.broadcastMarketResolved(
          parsedEvent.market_id,
          parsedEvent.winning_outcome,
          parsedEvent.winning_outcome_name,
          market.statement
        );
        console.log(`   📡 WebSocket broadcast sent`);
      } else {
        console.warn(`   ⚠️  WebSocket service not available`);
      }

      // Trigger auto-distribution (non-blocking)
      const autoDistService = await import("../routes/nautilusOracle")
        .then((m) => m.getAutoDistributionService())
        .catch(() => null);

      if (autoDistService) {
        console.log(
          `💰 [MarketResolved] Triggering auto-distribution for ${parsedEvent.market_id}`
        );

        // Run in background, don't block event processing
        autoDistService
          .distributeWinnings(parsedEvent.market_id)
          .then(() => {
            console.log(
              `✅ [MarketResolved] Auto-distribution completed for ${parsedEvent.market_id}`
            );
          })
          .catch((err) => {
            console.error(
              `❌ [MarketResolved] Auto-distribution failed for ${parsedEvent.market_id}:`,
              err
            );
          });
      } else {
        console.warn(
          "⚠️  [MarketResolved] Auto-distribution service not available"
        );
      }

      // Track oracle reputation (non-blocking)
      const oracleReputationService = await import("../routes/nautilusOracle")
        .then((m) => m.getOracleReputationService())
        .catch(() => null);

      if (oracleReputationService) {
        // Assume resolution was correct (we don't have ground truth until market settles)
        // In production, you might update this later based on community feedback
        const wasCorrect = true;
        const confidence = parsedEvent.final_probability / 10000; // Convert from basis points to 0-1
        // Note: Actual response time is logged when resolveAndSubmit completes
        // Here we only have the MarketResolved event, so we use an estimate
        const responseTime = 5000; // Average estimate - actual time logged elsewhere

        // Record on-chain (if configured)
        oracleReputationService
          .recordResolutionOnChain(
            parsedEvent.market_id,
            wasCorrect,
            confidence,
            responseTime
          )
          .catch((err) => {
            console.error(
              `❌ [MarketResolved] Failed to record on-chain reputation:`,
              err
            );
          });

        // Update backend metrics
        oracleReputationService
          .updateBackendMetrics(wasCorrect, responseTime, 0)
          .catch((err) => {
            console.error(
              `❌ [MarketResolved] Failed to update backend metrics:`,
              err
            );
          });
      }
    } catch (error) {
      console.error("❌ Error handling MarketResolved event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
        if (error.stack) {
          console.error(`   Stack: ${error.stack}`);
        }
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }

  console.log(`✅ [EVENT HANDLER] Finished processing MarketResolved events\n`);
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

      // Trigger oracle to process early resolution (non-blocking)
      const oracleType = (process.env.ORACLE_TYPE || "backend").toLowerCase();

      if (oracleType === "nautilus") {
        const nautilusOracleService = await import("../routes/nautilusOracle")
          .then((m) => m.getNautilusOracleService())
          .catch(() => null);

        if (nautilusOracleService) {
          console.log(
            `🤖 [EarlyResolution] Triggering Nautilus oracle for ${parsedEvent.market_id}`
          );

          // Run in background, don't block event processing
          nautilusOracleService
            .resolveEarly(
              parsedEvent.market_id,
              updatedMarket.statement,
              updatedMarket.walrusCid,
              updatedMarket.outcomes
            )
            .then((result) => {
              console.log(
                `✅ [EarlyResolution] Successfully resolved ${parsedEvent.market_id} early. Tx: ${result.txDigest} (${result.responseTime}ms)`
              );
            })
            .catch((err) => {
              console.error(
                `❌ [EarlyResolution] Failed to resolve ${parsedEvent.market_id} early:`,
                err
              );
            });
        } else {
          console.warn(
            "⚠️  [EarlyResolution] Nautilus oracle not available, skipping auto-resolution"
          );
        }
      } else {
        console.log(
          `ℹ️  [EarlyResolution] Using backend oracle (ORACLE_TYPE=${oracleType}). Early resolution will be handled by standalone oracle service.`
        );
      }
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

      // Trigger auto-distribution (non-blocking)
      // Note: MarketResolved event is also emitted, so distribution might be triggered twice
      // But the service handles this gracefully (users who already redeemed will be skipped)
      const autoDistService = await import("../routes/nautilusOracle")
        .then((m) => m.getAutoDistributionService())
        .catch(() => null);

      if (autoDistService) {
        console.log(
          `💰 [EarlyResolution] Triggering auto-distribution for ${parsedEvent.market_id}`
        );

        // Run in background
        autoDistService
          .distributeWinnings(parsedEvent.market_id)
          .then(() => {
            console.log(
              `✅ [EarlyResolution] Auto-distribution completed for ${parsedEvent.market_id}`
            );
          })
          .catch((err) => {
            console.error(
              `❌ [EarlyResolution] Auto-distribution failed for ${parsedEvent.market_id}:`,
              err
            );
          });
      }
    } catch (error) {
      console.error("Error handling EarlyResolutionCompleted event:", error);
    }
  }
}

// Comment event interfaces
interface CommentPostedEvent {
  comment_id: string;
  market_id: string;
  author: string;
  unencrypted_walrus_cid?: string;
  preview_walrus_cid?: string;
  walrus_cid: string;
  created_at: number; // Move contract uses created_at, not timestamp
  unlock_price: number;
  // Note: is_encrypted is derived from unlock_price > 0
  // Note: parent_id is not in the event (comments don't support replies in the contract yet)
}

interface CommentUpvotedEvent {
  comment_id: string;
  market_id: string;
  voter: string;
  new_total: number;
}

interface AccessPurchasedEvent {
  comment_id: string;
  purchaser: string;
  price: number;
}

interface CommentDeletedEvent {
  comment_id: string;
  market_id: string;
  author: string;
}

interface CommentEditedEvent {
  comment_id: string;
  market_id: string;
  author: string;
  unencrypted_walrus_cid: string;
  preview_walrus_cid: string;
  walrus_cid: string;
  edited_at: number;
}

// Comment event handlers
export async function handleCommentPostedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  if (events.length === 0) {
    return;
  }

  console.log(`📝 Processing ${events.length} CommentPosted event(s)`);

  for (const event of events) {
    try {
      if (!event.parsedJson) {
        console.error(`❌ CommentPosted event has no parsedJson field`);
        console.error(`   Event type: ${event.type}`);
        console.error(`   Event data:`, JSON.stringify(event, null, 2));
        continue;
      }

      const parsedEvent = event.parsedJson as CommentPostedEvent;

      // Handle ID types - they might be strings or objects with an 'id' field
      const commentId =
        typeof parsedEvent.comment_id === "string"
          ? parsedEvent.comment_id
          : (parsedEvent.comment_id as any)?.id ||
            String(parsedEvent.comment_id);

      const marketId =
        typeof parsedEvent.market_id === "string"
          ? parsedEvent.market_id
          : (parsedEvent.market_id as any)?.id || String(parsedEvent.market_id);

      console.log(`📝 CommentPosted event:`, {
        comment_id: commentId,
        market_id: marketId,
        author: parsedEvent.author,
        unlock_price: parsedEvent.unlock_price,
        created_at: parsedEvent.created_at,
        raw_parsedJson: parsedEvent,
      });

      // Check if comment already exists
      const existingComment = await Comment.findOne({
        commentId: commentId,
      });

      if (existingComment) {
        continue;
      }

      // Create new comment
      // Derive isEncrypted from unlock_price (if > 0, it's encrypted/premium)
      const isEncrypted = parsedEvent.unlock_price > 0;

      // Handle walrusCid: For unencrypted comments (unlock_price = 0), walrus_cid is empty
      // because it's only used for encrypted/premium content. The actual content is in
      // unencrypted_walrus_cid. We use unencrypted_walrus_cid as fallback to satisfy
      // the required field constraint in the Comment model.
      // Priority: walrus_cid (encrypted/premium) > unencrypted_walrus_cid > preview_walrus_cid
      const walrusCid = parsedEvent.walrus_cid?.trim() || 
                       parsedEvent.unencrypted_walrus_cid?.trim() || 
                       parsedEvent.preview_walrus_cid?.trim() || 
                       "";

      if (!walrusCid) {
        console.warn(`⚠️  Comment ${commentId} has no walrus CID, skipping...`);
        continue;
      }

      const comment = new Comment({
        commentId: commentId,
        marketId: marketId,
        author: parsedEvent.author,
        unencrypted_walrus_cid: parsedEvent.unencrypted_walrus_cid,
        preview_walrus_cid: parsedEvent.preview_walrus_cid,
        walrusCid: walrusCid,
        timestamp: parsedEvent.created_at, // Map created_at to timestamp
        parentId: undefined, // Comments don't support replies in the contract yet
        isEncrypted: isEncrypted,
        unlockPrice: parsedEvent.unlock_price,
        upvotes: 0,
        upvoters: [],
        purchasers: [parsedEvent.author], // Author automatically has access
        earningsAmount: 0,
      });

      await comment.save();
      console.log(`✅ Comment indexed: ${comment.commentId}`);
    } catch (error) {
      console.error("❌ Error handling CommentPosted event:");
      console.error(
        `   Event data:`,
        JSON.stringify(event.parsedJson, null, 2)
      );
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
        console.error(`   Stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleCommentUpvotedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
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
    } catch (error) {
      console.error("❌ Error handling CommentUpvoted event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleAccessPurchasedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as AccessPurchasedEvent;

      // Update comment with new purchaser and earnings
      await Comment.updateOne(
        { commentId: parsedEvent.comment_id },
        {
          $addToSet: { purchasers: parsedEvent.purchaser },
          $inc: { earningsAmount: parsedEvent.price },
        }
      );
    } catch (error) {
      console.error("❌ Error handling AccessPurchased event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleCommentDeletedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as CommentDeletedEvent;

      // Delete comment from database
      await Comment.deleteOne({ commentId: parsedEvent.comment_id });
    } catch (error) {
      console.error("❌ Error handling CommentDeleted event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleCommentEditedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  if (events.length === 0) {
    return;
  }

  console.log(`✏️ Processing ${events.length} CommentEdited event(s)`);

  for (const event of events) {
    try {
      if (!event.parsedJson) {
        console.error(`❌ CommentEdited event has no parsedJson field`);
        console.error(`   Event type: ${event.type}`);
        console.error(`   Event data:`, JSON.stringify(event, null, 2));
        continue;
      }

      const parsedEvent = event.parsedJson as CommentEditedEvent;

      // Handle ID types - they might be strings or objects with an 'id' field
      const commentId =
        typeof parsedEvent.comment_id === "string"
          ? parsedEvent.comment_id
          : (parsedEvent.comment_id as any)?.id ||
            String(parsedEvent.comment_id);

      const marketId =
        typeof parsedEvent.market_id === "string"
          ? parsedEvent.market_id
          : (parsedEvent.market_id as any)?.id || String(parsedEvent.market_id);

      console.log(`✏️ CommentEdited event:`, {
        comment_id: commentId,
        market_id: marketId,
        author: parsedEvent.author,
        unencrypted_walrus_cid: parsedEvent.unencrypted_walrus_cid,
        walrus_cid: parsedEvent.walrus_cid,
        edited_at: parsedEvent.edited_at,
        raw_parsedJson: parsedEvent,
      });

      // Find the existing comment
      const existingComment = await Comment.findOne({
        commentId: commentId,
      });

      if (!existingComment) {
        console.warn(
          `⚠️ CommentEdited event for non-existent comment: ${commentId}`
        );
        console.warn(
          `   This might happen if the comment was created before indexing started.`
        );
        console.warn(
          `   Consider creating the comment or ignoring this event.`
        );
        continue;
      }

      // Update comment with new CIDs
      await Comment.updateOne(
        { commentId: commentId },
        {
          $set: {
            unencrypted_walrus_cid: parsedEvent.unencrypted_walrus_cid,
            preview_walrus_cid: parsedEvent.preview_walrus_cid,
            walrusCid: parsedEvent.walrus_cid,
            // Optionally update timestamp to edited_at if you want to track last edit time
            // timestamp: parsedEvent.edited_at,
          },
        }
      );

      console.log(`✅ Comment updated: ${commentId}`);
    } catch (error) {
      console.error("❌ Error handling CommentEdited event:");
      console.error(
        `   Event data:`,
        JSON.stringify(event.parsedJson, null, 2)
      );
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
        console.error(`   Stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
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
  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    try {
      const parsedEvent = event.parsedJson as SealedMarketCreatedEvent;

      // Check if market already exists
      const existingMarket = await Market.findOne({
        marketId: parsedEvent.market_id,
      });

      if (existingMarket) {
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
              const evidence = await getMarketEvidence(market.walrusCid);
              if (evidence) {
                market.category = evidence.category;
                // Extract media blob IDs if this is a media verification market
                if (
                  evidence.marketType === "MEDIA_VERIFICATION" ||
                  evidence.marketType === "MULTI_OUTCOME_MEDIA"
                ) {
                  if (evidence.mediaBlobId) {
                    market.mediaBlobId = evidence.mediaBlobId;
                  }
                  if (evidence.metadataBlobId) {
                    market.metadataBlobId = evidence.metadataBlobId;
                  }
                  if (evidence.mediaType) {
                    market.mediaType = evidence.mediaType;
                  }
                }
              }
            } catch {
              // Silently fail - category is optional
            }
          }
        }
      } catch {
        // Silently fail - market object fetch is optional
      }

      await market.save();

      // Broadcast via WebSocket
      const ws = getWebSocketService();
      if (ws) {
        ws.broadcastMarketUpdate(parsedEvent.market_id);
      }
    } catch (error) {
      console.error(`❌ Error processing SealedMarketCreated event:`);
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleSealedTradeExecutedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    try {
      const parsedEvent = event.parsedJson as SealedTradeExecutedEvent;
      // For binary markets, outcome_probabilities[0] is YES probability
      const yesProbability = parsedEvent.outcome_probabilities?.[0] || 0;

      // Find market
      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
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

      // Broadcast via WebSocket (only probability change, no trader data)
      const ws = getWebSocketService();
      if (ws) {
        ws.broadcastMarketUpdate(parsedEvent.market_id);
      }
    } catch (error) {
      console.error(`❌ Error processing SealedTradeExecuted event:`);
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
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
}

// ========== Protocol Treasury Event Handlers ==========

// Fee event interfaces (currently unused but kept for future use)
// interface FeeCollectedEvent {
//   market_id: string;
//   trader: string;
//   fee_amount: number;
//   total_fees: number;
// }

// interface FeesWithdrawnEvent {
//   admin: string;
//   amount: number;
//   remaining_balance: number;
// }

export async function handleFeeCollectedEvents(
  _events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const _event of _events) {
    try {
      // Update market stats with fee information
      // Note: This could be used for analytics and revenue tracking
      // For now, we'll just process silently. Can be extended to update MarketStats model
    } catch (error) {
      console.error("❌ Error handling FeeCollected event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleFeesWithdrawnEvents(
  _events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const _event of _events) {
    try {
      // Process admin fee withdrawal (can be extended for audit logging)
    } catch (error) {
      console.error("❌ Error handling FeesWithdrawn event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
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

interface OracleReputationUpdatedEvent {
  oracle_address: string;
  reputation_id: string;
  total_resolutions: number;
  correct_resolutions: number;
  incorrect_resolutions: number;
  calibration_score: number;
  average_response_time_ms: number;
  stake_amount: number;
  slashed_amount: number;
  reputation_score: number;
  last_updated: number;
}

export async function handleOracleCreatedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as OracleCreatedEvent;

      // Check if oracle already exists
      const { Oracle } = await import("../models/Oracle");
      const existingOracle = await Oracle.findOne({
        address: parsedEvent.oracle_address,
      });

      if (existingOracle) {
        continue;
      }

      // Create oracle record
      // Safely get timestamp: try parsedEvent.timestamp, then event.timestampMs, then current time
      let timestamp: number;
      if (
        parsedEvent.timestamp != null &&
        !isNaN(Number(parsedEvent.timestamp))
      ) {
        timestamp = Number(parsedEvent.timestamp);
      } else if (
        event.timestampMs != null &&
        !isNaN(parseInt(event.timestampMs))
      ) {
        timestamp = parseInt(event.timestampMs);
      } else {
        timestamp = Date.now();
      }

      const oracle = new Oracle({
        address: parsedEvent.oracle_address,
        oracleId: parsedEvent.oracle_id,
        name: `Oracle ${parsedEvent.oracle_address.substring(0, 8)}`,
        type: "admin",
        isActive: true,
        createdAt: new Date(timestamp),
      });

      await oracle.save();
    } catch (error) {
      console.error("❌ Error handling OracleCreated event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleOracleRegisteredEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as OracleRegisteredEvent;

      // Update or create oracle record with reputation info
      // Safely get timestamp: try parsedEvent.timestamp, then event.timestampMs, then current time
      let timestamp: number;
      if (
        parsedEvent.timestamp != null &&
        !isNaN(Number(parsedEvent.timestamp))
      ) {
        timestamp = Number(parsedEvent.timestamp);
      } else if (
        event.timestampMs != null &&
        !isNaN(parseInt(event.timestampMs))
      ) {
        timestamp = parseInt(event.timestampMs);
      } else {
        timestamp = Date.now();
      }

      const { Oracle } = await import("../models/Oracle");
      await Oracle.findOneAndUpdate(
        { address: parsedEvent.oracle_address },
        {
          "onChain.oracleReputationId": parsedEvent.reputation_id,
          "onChain.registeredOnChain": true,
          "onChain.lastSyncedAt": new Date(timestamp),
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
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as ResolutionRecordedEvent;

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
    } catch (error) {
      console.error("❌ Error handling ResolutionRecorded event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleOracleReputationUpdatedEvents(
  events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as OracleReputationUpdatedEvent;

      console.log(
        `📊 [EVENT HANDLER] Processing OracleReputationUpdated event for ${parsedEvent.oracle_address}`
      );

      // Safely get timestamp: try parsedEvent.last_updated, then event.timestampMs, then current time
      let timestamp: number;
      if (
        parsedEvent.last_updated != null &&
        !isNaN(Number(parsedEvent.last_updated))
      ) {
        timestamp = Number(parsedEvent.last_updated);
      } else if (
        event.timestampMs != null &&
        !isNaN(parseInt(event.timestampMs))
      ) {
        timestamp = parseInt(event.timestampMs);
      } else {
        timestamp = Date.now();
      }

      const { Oracle } = await import("../models/Oracle");
      await Oracle.findOneAndUpdate(
        { address: parsedEvent.oracle_address },
        {
          "onChain.oracleReputationId": parsedEvent.reputation_id,
          "onChain.registeredOnChain": true,
          "onChain.reputationScore": parsedEvent.reputation_score,
          "onChain.calibrationScore": parsedEvent.calibration_score,
          "onChain.lastSyncedAt": new Date(timestamp),
          totalResolutions: parsedEvent.total_resolutions,
          correctResolutions: parsedEvent.correct_resolutions,
          averageResponseTime: parsedEvent.average_response_time_ms / 1000, // Convert to seconds
          stakes: {
            amount: parsedEvent.stake_amount,
          },
          $setOnInsert: {
            oracleId: parsedEvent.reputation_id,
            name: `Oracle ${parsedEvent.oracle_address.substring(0, 8)}`,
            type: "admin",
            isActive: true,
          },
        },
        { upsert: true, new: true }
      );

      console.log(
        `   ✅ Oracle reputation updated: ${parsedEvent.oracle_address} (score: ${parsedEvent.reputation_score}, resolutions: ${parsedEvent.total_resolutions})`
      );
    } catch (error) {
      console.error("❌ Error handling OracleReputationUpdated event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

// ========== Admin Event Handlers ==========

// Admin event interfaces (currently unused but kept for future use)
// interface AdminAddedEvent {
//   admin_address: string;
//   added_by: string;
//   timestamp: number;
// }

// interface AdminRemovedEvent {
//   admin_address: string;
//   removed_by: string;
//   timestamp: number;
// }

export async function handleAdminAddedEvents(
  _events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const _event of _events) {
    try {
      // Process admin addition (can be extended for audit logging)
    } catch (error) {
      console.error("❌ Error handling AdminAdded event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

export async function handleAdminRemovedEvents(
  _events: SuiEvent[],
  _client: SuiClient
): Promise<void> {
  for (const _event of _events) {
    try {
      // Process admin removal (can be extended for audit logging)
    } catch (error) {
      console.error("❌ Error handling AdminRemoved event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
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
  for (const event of events) {
    try {
      const parsedEvent = event.parsedJson as ResolutionRequestedEvent;

      console.log(
        `🔔 Resolution requested for market: ${parsedEvent.market_id}`
      );

      const market = await Market.findOne({ marketId: parsedEvent.market_id });

      if (!market) {
        console.warn(
          `⚠️  Market not found for resolution request: ${parsedEvent.market_id}`
        );
        continue;
      }

      // Trigger oracle if configured
      const oracleType = (process.env.ORACLE_TYPE || "backend").toLowerCase();

      if (oracleType === "nautilus") {
        // Dynamically import to avoid circular dependencies if possible, or just import at top
        const { getNautilusOracleService } = await import(
          "../routes/nautilusOracle"
        );
        const nautilusService = getNautilusOracleService();

        if (nautilusService) {
          console.log(
            `🤖 Triggering Nautilus oracle for market ${parsedEvent.market_id}`
          );

          // Run in background to not block event processing
          nautilusService
            .resolveAndSubmit(
              parsedEvent.market_id,
              parsedEvent.statement,
              parsedEvent.walrus_cid
            )
            .then((result) => {
              console.log(
                `✅ Nautilus oracle submitted resolution for ${parsedEvent.market_id}: ${result.txDigest}`
              );
            })
            .catch((err) => {
              console.error(
                `❌ Nautilus oracle failed to resolve ${parsedEvent.market_id}:`,
                err
              );
            });
        } else {
          console.log(
            `ℹ️  Nautilus oracle not configured, skipping automatic resolution`
          );
        }
      } else {
        console.log(
          `ℹ️  Using backend oracle (ORACLE_TYPE=${oracleType}). Resolution will be handled by standalone oracle service.`
        );
      }
    } catch (error) {
      console.error("❌ Error handling ResolutionRequested event:");
      if (error instanceof Error) {
        console.error(`   Error: ${error.message}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
    }
  }
}

// ========== SEAL Integration ==========
// Note: Encrypted comments now use SEAL for automatic key management
// No need to manually track purchaser keys - SEAL handles access control
