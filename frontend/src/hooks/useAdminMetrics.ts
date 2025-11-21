import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface LiquidityProvision {
  marketId: string;
  marketStatement?: string;
  amount: number;
  providedAt: Date;
  currentValue: number;
  profitLoss: number;
  isWithdrawn: boolean;
  withdrawnAt?: Date;
}

export interface TradingFee {
  marketId: string;
  feeAmount: number;
  collectedAt: Date;
  transactionDigest: string;
}

export interface MonthlyStats {
  month: string;
  liquidityProvided: number;
  feesGenerated: number;
  marketsCreated: number;
  profitLoss: number;
}

export interface RiskMetrics {
  maxDrawdown: number;
  sharpeRatio: number;
  winRate: number;
  currentDrawdown: number;
  consecutiveWins: number;
  consecutiveLosses: number;
}

export interface OracleStats {
  totalResolutions: number;
  correctResolutions: number;
  accuracyRate: number;
  averageResponseTime: number;
  totalFeesEarned: number;
}

export interface AdminMetrics {
  adminAddress: string;
  adminName: string;
  role: string;
  totalLiquidityProvided: number;
  activeLiquidity: number;
  liquidityProvisions: LiquidityProvision[];
  totalProfitLoss: number;
  realizedProfitLoss: number;
  unrealizedProfitLoss: number;
  totalFeesGenerated: number;
  feesCollectedThisMonth: number;
  feesCollectedThisYear: number;
  tradingFees: TradingFee[];
  marketsCreated: number;
  activeMarkets: number;
  resolvedMarkets: number;
  totalVolumeGenerated: number;
  monthlyStats: MonthlyStats[];
  riskMetrics: RiskMetrics;
  oracleStats?: OracleStats;
}

export interface UseAdminMetricsOptions {
  adminAddress?: string;
  autoRefresh?: number; // Auto-refresh interval in ms
}

export interface UseAdminMetricsReturn {
  metrics: AdminMetrics | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Hook to fetch admin metrics
 * @param options - Admin address and refresh options
 * @returns Admin metrics, loading state, error, and refetch function
 */
export function useAdminMetrics(
  options: UseAdminMetricsOptions
): UseAdminMetricsReturn {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = async () => {
    if (!options.adminAddress) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/admin-metrics/${options.adminAddress}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch admin metrics: ${response.statusText}`);
      }

      const data = await response.json();
      setMetrics(data.metrics);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch admin metrics');
      console.error('Error fetching admin metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();

    // Auto-refresh if specified
    if (options.autoRefresh && options.autoRefresh > 0) {
      const interval = setInterval(fetchMetrics, options.autoRefresh);
      return () => clearInterval(interval);
    }
  }, [options.adminAddress, options.autoRefresh]);

  return {
    metrics,
    loading,
    error,
    refetch: fetchMetrics,
  };
}

/**
 * Hook to add liquidity provision
 */
export function useAddLiquidity() {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addLiquidity = async (
    adminAddress: string,
    provision: {
      marketId: string;
      amount: number;
      marketStatement?: string;
    }
  ): Promise<{ success: boolean }> => {
    try {
      setAdding(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/admin-metrics/${adminAddress}/liquidity/add`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(provision),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add liquidity');
      }

      return { success: true };
    } catch (err: any) {
      setError(err.message || 'Failed to add liquidity');
      console.error('Error adding liquidity:', err);
      return { success: false };
    } finally {
      setAdding(false);
    }
  };

  return {
    addLiquidity,
    adding,
    error,
  };
}

/**
 * Hook to record trading fee
 */
export function useRecordFee() {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recordFee = async (
    adminAddress: string,
    fee: {
      marketId: string;
      feeAmount: number;
      transactionDigest: string;
    }
  ): Promise<{ success: boolean }> => {
    try {
      setRecording(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/admin-metrics/${adminAddress}/fees/add`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fee),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to record fee');
      }

      return { success: true };
    } catch (err: any) {
      setError(err.message || 'Failed to record fee');
      console.error('Error recording fee:', err);
      return { success: false };
    } finally {
      setRecording(false);
    }
  };

  return {
    recordFee,
    recording,
    error,
  };
}
