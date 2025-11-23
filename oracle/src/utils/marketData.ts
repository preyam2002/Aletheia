/**
 * Unified market data access utility
 * Provides abstraction over MongoDB and blockchain sources
 */

import { SuiClient } from "@mysten/sui/client";
import Market from "../models/Market";

/**
 * Unified market data interface
 * Combines fields from both MongoDB and blockchain sources
 */
export interface MarketData {
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  initialFunding?: number;
  isResolved: boolean;
  finalProbability?: number;
  hasEarlyResolutionRequest?: boolean;
  earlyResolutionRequestedAt?: number;
  earlyResolutionRequester?: string;
  earlyResolutionSealUrl?: string;
  resolutionRequestedAt?: number;
  category?: string;
  privacyMode?: string;
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
  anonymizeTraders?: boolean;
  keyServers?: string[];
  publicKeys?: string[];
  sealThreshold?: number;
  marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
  outcomes?: string[];
  outcomeCount?: number;
  winningOutcomeIndex?: number;
  asset?: string;
  timeframe?: number;
  currentPrice?: number;
  yieldEnabled?: boolean;
  duration?: number;
  totalYieldDistributed?: number;
  estimatedYield?: number;
  outcome?: boolean;
  endTime?: number;
  currentProbability?: number;
  totalVolume?: number;
  description?: string;
  qYes?: number;
  qNo?: number;
  totalFeesPaid?: number;
}

/**
 * Market fields from blockchain (raw format)
 */
export interface MarketFields {
  fields: Record<string, unknown>;
}

/**
 * Fetch market data from MongoDB (preferred, faster)
 * @throws Error if market not found
 */
export async function fetchMarketFromMongo(
  marketId: string
): Promise<MarketData> {
  const market = await Market.findOne({ marketId });

  if (!market) {
    throw new Error(`Market ${marketId} not found in MongoDB`);
  }

  return {
    marketId: market.marketId,
    statement: market.statement,
    creator: market.creator,
    createdAt: market.createdAt,
    closeTime: market.closeTime,
    resolveTime: market.resolveTime,
    walrusCid: market.walrusCid,
    liquidityParam: market.liquidityParam,
    initialFunding: market.initialFunding,
    isResolved: market.isResolved,
    finalProbability: market.finalProbability,
    hasEarlyResolutionRequest: market.hasEarlyResolutionRequest,
    earlyResolutionRequestedAt: market.earlyResolutionRequestedAt,
    earlyResolutionRequester: market.earlyResolutionRequester,
    earlyResolutionSealUrl: market.earlyResolutionSealUrl,
    resolutionRequestedAt: market.resolutionRequestedAt,
    category: market.category,
    privacyMode: market.privacyMode,
    sealEnabled: market.sealEnabled,
    nautilusEnabled: market.nautilusEnabled,
    anonymizeTraders: market.anonymizeTraders,
    keyServers: market.keyServers,
    publicKeys: market.publicKeys,
    sealThreshold: market.sealThreshold,
    marketType: market.marketType,
    outcomes: market.outcomes,
    outcomeCount: market.outcomeCount,
    winningOutcomeIndex: market.winningOutcomeIndex,
    asset: market.asset,
    timeframe: market.timeframe,
    currentPrice: market.currentPrice,
    yieldEnabled: market.yieldEnabled,
    duration: market.duration,
    totalYieldDistributed: market.totalYieldDistributed,
    estimatedYield: market.estimatedYield,
    outcome: market.outcome,
    endTime: market.endTime,
    currentProbability: market.currentProbability,
    totalVolume: market.totalVolume,
    description: market.description,
    qYes: market.qYes,
    qNo: market.qNo,
    totalFeesPaid: market.totalFeesPaid,
  };
}

/**
 * Fetch market object from blockchain (fallback)
 * @throws Error if market not found or invalid
 */
export async function fetchMarketFromBlockchain(
  client: SuiClient,
  marketId: string
): Promise<MarketFields> {
  const marketObject = await client.getObject({
    id: marketId,
    options: {
      showContent: true,
    },
  });

  if (!marketObject.data || !("content" in marketObject.data)) {
    throw new Error(`Market ${marketId} not found`);
  }

  const content = marketObject.data.content as MarketFields;
  return content;
}

/**
 * Fetch market data, preferring MongoDB with blockchain fallback
 * @throws Error if market not found in either source
 */
export async function fetchMarket(
  client: SuiClient,
  marketId: string
): Promise<MarketData> {
  // Try MongoDB first (faster)
  try {
    return await fetchMarketFromMongo(marketId);
  } catch {
    // Fallback to blockchain
    const fields = await fetchMarketFromBlockchain(client, marketId);
    
    // Convert blockchain fields to MarketData format
    // Note: This is a simplified conversion - some fields may not be available
    return {
      marketId,
      statement: (fields.fields.statement as string) || "",
      creator: (fields.fields.creator as string) || "",
      createdAt: 0,
      closeTime: 0,
      resolveTime: 0,
      walrusCid: (fields.fields.walrus_cid as string) || "",
      liquidityParam: Number(fields.fields.liquidity_param || 0),
      isResolved: (fields.fields.is_resolved as boolean) ?? false,
      winningOutcomeIndex: extractWinningOutcomeFromFields(fields) ?? undefined,
    };
  }
}

/**
 * Check if a market is resolved
 * Works with both MarketData and MarketFields
 */
export function isMarketResolved(
  market: MarketData | MarketFields
): boolean {
  if ("isResolved" in market) {
    return market.isResolved ?? false;
  }
  // Handle MarketFields from blockchain
  return (market.fields.is_resolved as boolean) ?? false;
}

/**
 * Extract the winning outcome index from market data
 * Works with both MarketData and MarketFields
 */
export function extractWinningOutcome(
  market: MarketData | MarketFields
): number | null {
  // Handle MarketData from MongoDB
  if ("winningOutcomeIndex" in market) {
    return market.winningOutcomeIndex ?? null;
  }
  
  // Handle MarketFields from blockchain
  if ("fields" in market) {
    return extractWinningOutcomeFromFields(market);
  }
  
  return null;
}

/**
 * Extract winning outcome from blockchain MarketFields
 * Handles multiple formats: direct u64, Option<u64>
 */
function extractWinningOutcomeFromFields(fields: MarketFields): number | null {
  const outcomeField = fields.fields.winning_outcome;

  if (outcomeField === null || outcomeField === undefined) {
    return null;
  }

  // Handle direct u64 value (string or number)
  if (typeof outcomeField === "string" || typeof outcomeField === "number") {
    const value =
      typeof outcomeField === "string"
        ? parseInt(outcomeField, 10)
        : outcomeField;
    return isNaN(value) ? null : value;
  }

  // Handle Option<u64> format { vec: [u64] }
  if (typeof outcomeField === "object" && outcomeField !== null) {
    const obj = outcomeField as { vec?: (string | number)[] };
    if (obj.vec && Array.isArray(obj.vec) && obj.vec.length > 0) {
      const value = obj.vec[0];
      return typeof value === "string" ? parseInt(value, 10) : value;
    }
  }

  return null;
}

// Legacy exports for backward compatibility during migration
export const isMarketResolvedFromMongo = isMarketResolved;
export const extractWinningOutcomeFromMongo = extractWinningOutcome;

