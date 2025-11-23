import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface PortfolioPosition {
  _id?: string;
  trader: string;
  marketId: string;
  statement: string;
  category?: string;
  position: 'YES' | 'NO' | string; // For multi-outcome, can be outcome name
  outcomeIndex?: number; // For multi-outcome markets
  shares: number;
  avgEntryPrice: number;
  totalCost: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
  marketStatus: 'active' | 'closed' | 'resolved';
  lastUpdated: Date;
}

export interface PortfolioSummary {
  totalPositions: number;
  totalInvested: number;
  currentValue: number;
  unrealizedPnL: number;
}

export interface PortfolioData {
  positions: PortfolioPosition[];
  summary: PortfolioSummary;
}

interface UsePortfolioReturn {
  positions: PortfolioPosition[];
  summary: PortfolioSummary | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function usePortfolio(address: string | null): UsePortfolioReturn {
  const [positions, setPositions] = useState<PortfolioPosition[]>([]);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPortfolio = async (showLoading = true) => {
    if (!address) {
      setPositions([]);
      setSummary(null);
      return;
    }

    if (showLoading) {
      setLoading(true);
    }
    setError(null);

    try {
      console.log(`[Portfolio] Fetching portfolio for ${address}`);
      const response = await fetch(`${API_URL}/api/portfolio?address=${address}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch portfolio: ${response.statusText}`);
      }

      const data: PortfolioData = await response.json();
      console.log(`[Portfolio] Received ${data.positions.length} positions`);

      setPositions(data.positions || []);
      setSummary(data.summary || null);
    } catch (err) {
      console.error('Error fetching portfolio:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch portfolio');
      setPositions([]);
      setSummary(null);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchPortfolio(true); // Show loading on initial fetch

    // Auto-refresh portfolio every 5 seconds to catch updates from trades
    // This ensures share counts stay in sync even when trades happen on other pages
    const pollInterval = setInterval(() => {
      fetchPortfolio(false); // Don't show loading indicator on polling refreshes
    }, 5000);

    return () => clearInterval(pollInterval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  return {
    positions,
    summary,
    loading,
    error,
    refetch: () => fetchPortfolio(true), // Show loading when user manually refreshes
  };
}

