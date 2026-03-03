import { useState, useEffect, useCallback } from "react";
import { withRetry, formatErrorMessage } from "@/lib/utils";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

export interface Market {
  id: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  qYes: number;
  qNo: number;
  isResolved: boolean;
  outcome?: boolean;
  probabilityYes: number; // in basis points (0-10000)
  category?: string;
  privacyMode?: string;
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
  anonymizeTraders?: boolean;
  // Pool-based market fields (for token-based markets)
  yesPoolId?: string;
  noPoolId?: string;
  yesPool?: number;
  noPool?: number;
  // Multi-outcome market fields
  marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
  outcomes?: string[];
  outcomeCount?: number;
  winningOutcomeIndex?: number;
  outcomeProbabilities?: number[]; // For multi-outcome markets
  // Media verification fields
  mediaBlobId?: string; // Walrus CID of media file
  metadataBlobId?: string; // Walrus CID of metadata JSON
  mediaType?: string; // MIME type of media file
}

interface BackendMarket {
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  isResolved: boolean;
  outcome?: boolean;
  category?: string;
  privacyMode?: string;
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
  anonymizeTraders?: boolean;
  // Multi-outcome market fields
  marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
  outcomes?: string[];
  outcomeCount?: number;
  winningOutcomeIndex?: number;
  // Media verification fields
  mediaBlobId?: string;
  metadataBlobId?: string;
  mediaType?: string;
}

interface ProbabilityData {
  probabilityYes?: number;
  qYes?: number;
  qNo?: number;
  outcomeProbabilities?: number[];
  outcomeCount?: number;
}

export function useMarkets() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMarkets = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      console.log(
        "Fetching markets from backend API:",
        `${API_URL}/api/markets`
      );

      // Fetch all markets from backend with retry logic
      const response = await withRetry(
        () => fetch(`${API_URL}/api/markets`),
        {
          maxAttempts: 3,
          delayMs: 1000,
          exponentialBackoff: true,
          onRetry: (attempt, error) => {
            console.log(`Retry attempt ${attempt} after error:`, error.message);
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch markets: ${response.statusText}`);
      }

      const backendMarkets: BackendMarket[] = await response.json();
      console.log(`Fetched ${backendMarkets.length} markets from backend`);

      // Fetch current probability for each market
      const marketsWithProbability = await Promise.all(
        backendMarkets.map(async (market): Promise<Market | null> => {
          try {
            // Fetch current probability
            const probResponse = await fetch(
              `${API_URL}/api/markets/${market.marketId}/probability/current`
            );

            let probabilityData: ProbabilityData;
            if (probResponse.ok) {
              probabilityData = await probResponse.json();
            } else {
              // Fallback to 50/50 if no probability data yet
              if (market.outcomeCount && market.outcomeCount > 2) {
                // Multi-outcome market fallback
                const equalProb = Math.round(10000 / market.outcomeCount);
                probabilityData = {
                  outcomeProbabilities: Array(market.outcomeCount).fill(equalProb),
                  outcomeCount: market.outcomeCount,
                };
              } else {
                // Binary market fallback
                probabilityData = {
                  probabilityYes: 5000,
                  qYes: 0,
                  qNo: 0,
                };
              }
            }

            const marketData: Market = {
              id: market.marketId,
              statement: market.statement,
              creator: market.creator,
              createdAt: market.createdAt,
              closeTime: market.closeTime,
              resolveTime: market.resolveTime,
              walrusCid: market.walrusCid,
              liquidityParam: market.liquidityParam,
              qYes: probabilityData.qYes || 0,
              qNo: probabilityData.qNo || 0,
              isResolved: market.isResolved,
              outcome: market.outcome,
              probabilityYes: probabilityData.probabilityYes || 5000,
              category: market.category,
              privacyMode: market.privacyMode,
              sealEnabled: market.sealEnabled,
              nautilusEnabled: market.nautilusEnabled,
              anonymizeTraders: market.anonymizeTraders,
              // Multi-outcome market fields
              marketType: market.marketType,
              outcomes: market.outcomes,
              outcomeCount: market.outcomeCount,
              winningOutcomeIndex: market.winningOutcomeIndex,
              outcomeProbabilities: probabilityData.outcomeProbabilities,
              // Media verification fields
              mediaBlobId: market.mediaBlobId,
              metadataBlobId: market.metadataBlobId,
              mediaType: market.mediaType,
            };

            return marketData;
          } catch (err) {
            console.warn(
              `Failed to fetch probability for market ${market.marketId}:`,
              err
            );
            // Return market with default probability
            let defaultOutcomeProbabilities: number[] | undefined;
            if (market.outcomeCount && market.outcomeCount > 2) {
              const equalProb = Math.round(10000 / market.outcomeCount);
              defaultOutcomeProbabilities = Array(market.outcomeCount).fill(equalProb);
            }

            return {
              id: market.marketId,
              statement: market.statement,
              creator: market.creator,
              createdAt: market.createdAt,
              closeTime: market.closeTime,
              resolveTime: market.resolveTime,
              walrusCid: market.walrusCid,
              liquidityParam: market.liquidityParam,
              qYes: 0,
              qNo: 0,
              isResolved: market.isResolved,
              outcome: market.outcome,
              probabilityYes: 5000, // 50% default
              category: market.category,
              privacyMode: market.privacyMode,
              sealEnabled: market.sealEnabled,
              nautilusEnabled: market.nautilusEnabled,
              anonymizeTraders: market.anonymizeTraders,
              // Multi-outcome market fields
              marketType: market.marketType,
              outcomes: market.outcomes,
              outcomeCount: market.outcomeCount,
              winningOutcomeIndex: market.winningOutcomeIndex,
              outcomeProbabilities: defaultOutcomeProbabilities,
              // Media verification fields
              mediaBlobId: market.mediaBlobId,
              metadataBlobId: market.metadataBlobId,
              mediaType: market.mediaType,
            };
          }
        })
      );

      const validMarkets = marketsWithProbability.filter(
        (m): m is Market => m !== null
      );

      // Sort by creation time (newest first)
      validMarkets.sort((a, b) => b.createdAt - a.createdAt);

      console.log(`Successfully loaded ${validMarkets.length} markets`);
      setMarkets(validMarkets);
    } catch (err) {
      console.error("Error fetching markets:", err);
      const errorMessage = formatErrorMessage(err);
      setError(errorMessage);
      setMarkets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMarkets();
    const interval = setInterval(fetchMarkets, 10000);
    return () => clearInterval(interval);
  }, [fetchMarkets]);

  return { markets, loading, error, refetch: fetchMarkets };
}
