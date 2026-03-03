import { SuiClient, SuiEvent } from "@mysten/sui/client";
import Market from "../models/Market";
import Trade from "../models/Trade";
import ProbabilitySnapshot from "../models/ProbabilitySnapshot";
import Comment from "../models/Comment";
import { EarlyResolution } from "../models/EarlyResolution";

function toNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export async function handleMarketCreatedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const marketId = toStr(p.market_id || p.marketId);
    if (!marketId) continue;

    await Market.updateOne(
      { marketId },
      {
        $setOnInsert: {
          marketId,
          statement: toStr(p.statement),
          creator: toStr(p.creator),
          createdAt: toNum(p.created_at || p.createdAt, Date.now()),
          closeTime: toNum(p.close_time || p.closeTime, Date.now()),
          resolveTime: toNum(p.resolve_time || p.resolveTime, Date.now()),
          walrusCid: toStr(p.walrus_cid || p.walrusCid),
          liquidityParam: toNum(p.liquidity_param || p.liquidityParam, 1000),
          qYes: 0,
          qNo: 0,
          probabilityYes: 5000,
          isResolved: false,
          outcomeCount: toNum(p.outcome_count, 2),
          outcomes: Array.isArray(p.outcomes) ? p.outcomes : ["YES", "NO"],
          marketType: toNum(p.outcome_count, 2) > 2 ? "multi-outcome" : "binary",
        },
      },
      { upsert: true }
    );
  }
}

export async function handleSharesPurchasedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const marketId = toStr(p.market_id || p.marketId);
    if (!marketId) continue;

    const timestamp = toNum(p.timestamp, Date.now());
    const probabilityYes = toNum(p.new_probability || p.probability_yes, 5000);

    await Trade.create({
      marketId,
      trader: toStr(p.buyer || p.trader),
      outcomeIndex: toNum(p.outcome_index, 0),
      quantity: toNum(p.quantity),
      cost: toNum(p.cost),
      fee: toNum(p.fee),
      probabilityAfter: probabilityYes,
      timestamp,
      isSell: false,
      txDigest: toStr(event.id?.txDigest),
      eventSeq: toNum(event.id?.eventSeq),
    });

    await Market.updateOne(
      { marketId },
      {
        $set: { probabilityYes },
      }
    );

    await ProbabilitySnapshot.create({
      marketId,
      probabilityYes,
      qYes: toNum(p.q_yes),
      qNo: toNum(p.q_no),
      timestamp,
      outcomeProbabilities: Array.isArray(p.outcome_probabilities)
        ? (p.outcome_probabilities as number[])
        : undefined,
      outcomeCount: toNum(p.outcome_count, undefined as unknown as number),
    });
  }
}

export async function handleSharesSoldEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const marketId = toStr(p.market_id || p.marketId);
    if (!marketId) continue;

    const timestamp = toNum(p.timestamp, Date.now());
    const probabilityYes = toNum(p.new_probability || p.probability_yes, 5000);

    await Trade.create({
      marketId,
      trader: toStr(p.seller || p.trader),
      outcomeIndex: toNum(p.outcome_index, 0),
      quantity: toNum(p.quantity),
      cost: toNum(p.proceeds || p.cost),
      fee: toNum(p.fee),
      probabilityAfter: probabilityYes,
      timestamp,
      isSell: true,
      txDigest: toStr(event.id?.txDigest),
      eventSeq: toNum(event.id?.eventSeq),
    });

    await Market.updateOne({ marketId }, { $set: { probabilityYes } });

    await ProbabilitySnapshot.create({
      marketId,
      probabilityYes,
      qYes: toNum(p.q_yes),
      qNo: toNum(p.q_no),
      timestamp,
    });
  }
}

export async function handleMarketResolvedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const marketId = toStr(p.market_id || p.marketId);
    if (!marketId) continue;

    const winningOutcomeIndex = toNum(p.winning_outcome_index, 0);
    await Market.updateOne(
      { marketId },
      {
        $set: {
          isResolved: true,
          winningOutcomeIndex,
          outcome: winningOutcomeIndex === 0,
          resolvedAt: toNum(p.timestamp, Date.now()),
        },
      }
    );
  }
}

export async function handleResolutionRequestedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}

export async function handleEarlyResolutionRequestedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const marketId = toStr(p.market_id || p.marketId);
    if (!marketId) continue;
    await EarlyResolution.updateOne(
      { marketId, status: { $in: ["pending", "voting"] } },
      {
        $setOnInsert: {
          marketId,
          requester: toStr(p.requester),
          sealBlobId: toStr(p.seal_blob_id),
          depositTxDigest: toStr(event.id?.txDigest),
          depositAmount: toNum(p.deposit_amount),
          status: "voting",
          requiredVotes: 3,
          requiredConsensus: 66,
          approveVotes: 0,
          rejectVotes: 0,
          abstainVotes: 0,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );
  }
}

export async function handleEarlyResolutionCompletedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}

export async function handleCommentPostedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const commentId = toStr(p.comment_id || p.commentId);
    if (!commentId) continue;
    await Comment.updateOne(
      { commentId },
      {
        $setOnInsert: {
          commentId,
          marketId: toStr(p.market_id),
          author: toStr(p.author),
          walrusCid: toStr(p.walrus_cid),
          createdAt: toNum(p.created_at, Date.now()),
          upvotes: 0,
          accessCount: 0,
          isDeleted: false,
        },
      },
      { upsert: true }
    );
  }
}

export async function handleCommentUpvotedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const commentId = toStr(p.comment_id || p.commentId);
    if (!commentId) continue;
    await Comment.updateOne({ commentId }, { $inc: { upvotes: 1 } });
  }
}

export async function handleAccessPurchasedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const commentId = toStr(p.comment_id || p.commentId);
    if (!commentId) continue;
    await Comment.updateOne({ commentId }, { $inc: { accessCount: 1 } });
  }
}

export async function handleCommentDeletedEvents(events: SuiEvent[], _client: SuiClient): Promise<void> {
  for (const event of events) {
    const p = (event.parsedJson ?? {}) as Record<string, unknown>;
    const commentId = toStr(p.comment_id || p.commentId);
    if (!commentId) continue;
    await Comment.updateOne({ commentId }, { $set: { isDeleted: true } });
  }
}

export async function handleCommentEditedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}

export async function handleSealedMarketCreatedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleSealedTradeExecutedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleSealedMarketResolvedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleFeeCollectedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleFeesWithdrawnEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleOracleCreatedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleOracleRegisteredEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleResolutionRecordedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleOracleReputationUpdatedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleAdminAddedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
export async function handleAdminRemovedEvents(_events: SuiEvent[], _client: SuiClient): Promise<void> {}
