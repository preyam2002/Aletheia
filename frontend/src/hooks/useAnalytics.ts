import { useState, useEffect, useCallback } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface UserStats {
  userAddress: string;
  totalTrades: number;
  totalVolume: number;
  totalProfit: number;
  marketsTraded: number;
  marketsWon: number;
  marketsLost: number;
  winRate: number;
  averageReturn: number;
  bestTrade?: {
    marketId: string;
    profit: number;
    timestamp: number;
  };
  worstTrade?: {
    marketId: string;
    loss: number;
    timestamp: number;
  };
  categoryBreakdown: Array<{
    category: string;
    trades: number;
    volume: number;
    profit: number;
  }>;
  lastUpdated: number;
}

export interface GlobalStats {
  users: number;
  markets: number;
  totalVolume: number;
  totalTrades: number;
  volume24h: number;
  trades24h: number;
}

export interface LeaderboardEntry {
  userAddress: string;
  totalTrades: number;
  totalVolume: number;
  totalProfit: number;
  winRate: number;
}

export function useUserStats() {
  const account = useCurrentAccount();
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    if (!account) {
      setStats(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/analytics/user/${account.address}`
      );

      if (!response.ok) {
        throw new Error('Failed to fetch user statistics');
      }

      const data = await response.json();
      setStats(data);
    } catch (err) {
      console.error('Error fetching user stats:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch stats');
    } finally {
      setLoading(false);
    }
  }, [account]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, loading, error, refetch: fetchStats };
}

export function useGlobalStats() {
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${API_URL}/api/analytics/global`);

      if (!response.ok) {
        throw new Error('Failed to fetch global statistics');
      }

      const data = await response.json();
      setStats(data);
    } catch (err) {
      console.error('Error fetching global stats:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch stats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, loading, error, refetch: fetchStats };
}

export function useLeaderboard(
  metric: 'profit' | 'volume' | 'winRate' = 'profit',
  limit: number = 10
) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLeaderboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/analytics/leaderboard?metric=${metric}&limit=${limit}`
      );

      if (!response.ok) {
        throw new Error('Failed to fetch leaderboard');
      }

      const data = await response.json();
      setLeaderboard(data);
    } catch (err) {
      console.error('Error fetching leaderboard:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch leaderboard');
    } finally {
      setLoading(false);
    }
  }, [metric, limit]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  return { leaderboard, loading, error, refetch: fetchLeaderboard };
}
