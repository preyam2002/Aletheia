import { useState, useEffect, useCallback } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface ProbabilitySnapshot {
  timestamp: number;
  // Binary market fields (for backward compatibility)
  probabilityYes?: number;
  qYes?: number;
  qNo?: number;
  // Multi-outcome market fields
  outcomeProbabilities?: number[]; // Array of probabilities in basis points (0-10000) for each outcome
  outcomeShares?: number[]; // Array of share quantities for each outcome
  outcomeCount?: number; // Number of outcomes for this market
}

export function useProbabilityHistory(marketId: string, limit: number = 100) {
  const [data, setData] = useState<ProbabilitySnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!marketId) return;

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/markets/${marketId}/probability?limit=${limit}`
      );

      if (!response.ok) {
        throw new Error('Failed to fetch probability history');
      }

      const snapshots = await response.json();
      setData(snapshots);
    } catch (err) {
      console.error('Error fetching probability history:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [marketId, limit]);

  useEffect(() => {
    if (!marketId) return;

    fetchHistory();

    // Poll every 10 seconds for updates
    const interval = setInterval(fetchHistory, 10000);
    return () => clearInterval(interval);
  }, [marketId, limit, fetchHistory]);

  return { data, loading, error, refetch: fetchHistory };
}
