import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface Oracle {
  oracleId: string;
  name: string;
  type: 'ai' | 'admin' | 'hybrid';
  address: string;
  description?: string;
  trustScore: number;
  accuracyRate: number;
  totalResolutions: number;
  correctResolutions: number;
  isActive: boolean;
  specializations: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface UseOraclesOptions {
  isActive?: boolean;
  type?: 'ai' | 'admin' | 'hybrid';
  sortBy?: 'trust' | 'accuracy' | 'resolutions';
  autoRefresh?: number; // Auto-refresh interval in ms
}

export interface UseOraclesReturn {
  oracles: Oracle[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Hook to fetch and manage oracles
 * @param options - Filtering and sorting options
 * @returns Oracle data, loading state, error, and refetch function
 */
export function useOracles(options: UseOraclesOptions = {}): UseOraclesReturn {
  const [oracles, setOracles] = useState<Oracle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOracles = async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (options.isActive !== undefined) params.append('isActive', String(options.isActive));
      if (options.type) params.append('type', options.type);
      if (options.sortBy) params.append('sortBy', options.sortBy);

      const response = await fetch(`${API_URL}/api/oracles?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch oracles: ${response.statusText}`);
      }

      const data = await response.json();
      setOracles(data.oracles || []);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch oracles');
      console.error('Error fetching oracles:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOracles();

    // Auto-refresh if specified
    if (options.autoRefresh && options.autoRefresh > 0) {
      const interval = setInterval(fetchOracles, options.autoRefresh);
      return () => clearInterval(interval);
    }
  }, [options.isActive, options.type, options.sortBy, options.autoRefresh]);

  return {
    oracles,
    loading,
    error,
    refetch: fetchOracles,
  };
}

/**
 * Hook to fetch a single oracle by ID or address
 */
export function useOracle(idOrAddress: string) {
  const [oracle, setOracle] = useState<Oracle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOracle = async () => {
    if (!idOrAddress) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${API_URL}/api/oracles/${idOrAddress}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch oracle: ${response.statusText}`);
      }

      const data = await response.json();
      setOracle(data.oracle);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch oracle');
      console.error('Error fetching oracle:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOracle();
  }, [idOrAddress]);

  return {
    oracle,
    loading,
    error,
    refetch: fetchOracle,
  };
}
