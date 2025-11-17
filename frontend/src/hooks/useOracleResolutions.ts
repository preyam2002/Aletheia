import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface OracleOpinion {
  oracleId: string;
  oracleAddress: string;
  oracleName: string;
  vote: boolean | null; // true=YES, false=NO, null=UNDECIDED
  confidence: number;
  reasoning: string;
  evidence?: string;
  submittedAt: Date;
  responseTime: number; // milliseconds
}

export interface OracleResolution {
  resolutionId: string;
  marketId: string;
  marketStatement?: string;
  requestedAt: Date;
  votingDeadline: Date;
  requiredVotes: number;
  requiredConsensus: number;
  opinions: OracleOpinion[];
  status: 'pending' | 'voting' | 'resolved' | 'failed';
  finalResolution?: {
    outcome: boolean;
    consensusReached: boolean;
    votesYes: number;
    votesNo: number;
    votesUndecided: number;
    consensusPercentage: number;
    resolvedAt: Date;
  };
}

export interface UsePendingResolutionsOptions {
  oracleAddress?: string;
  autoRefresh?: number; // Auto-refresh interval in ms
}

export interface UsePendingResolutionsReturn {
  resolutions: OracleResolution[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Hook to fetch pending resolutions for an oracle
 * @param options - Oracle address and refresh options
 * @returns Pending resolutions, loading state, error, and refetch function
 */
export function usePendingResolutions(
  options: UsePendingResolutionsOptions
): UsePendingResolutionsReturn {
  const [resolutions, setResolutions] = useState<OracleResolution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchResolutions = async () => {
    if (!options.oracleAddress) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/oracle-resolutions/pending/${options.oracleAddress}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch resolutions: ${response.statusText}`);
      }

      const data = await response.json();
      setResolutions(data.resolutions || []);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch resolutions');
      console.error('Error fetching resolutions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResolutions();

    // Auto-refresh if specified
    if (options.autoRefresh && options.autoRefresh > 0) {
      const interval = setInterval(fetchResolutions, options.autoRefresh);
      return () => clearInterval(interval);
    }
  }, [options.oracleAddress, options.autoRefresh]);

  return {
    resolutions,
    loading,
    error,
    refetch: fetchResolutions,
  };
}

/**
 * Hook to submit an oracle opinion on a resolution
 */
export function useSubmitOpinion() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitOpinion = async (
    resolutionId: string,
    opinion: {
      oracleAddress: string;
      vote: boolean | null;
      confidence: number;
      reasoning: string;
      evidence?: string;
    }
  ): Promise<{ success: boolean; resolution?: OracleResolution }> => {
    try {
      setSubmitting(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/oracle-resolutions/${resolutionId}/submit-opinion`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(opinion),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to submit opinion');
      }

      const data = await response.json();
      return { success: true, resolution: data.resolution };
    } catch (err: any) {
      setError(err.message || 'Failed to submit opinion');
      console.error('Error submitting opinion:', err);
      return { success: false };
    } finally {
      setSubmitting(false);
    }
  };

  return {
    submitOpinion,
    submitting,
    error,
  };
}

/**
 * Hook to fetch a specific resolution by ID
 */
export function useResolution(resolutionId: string) {
  const [resolution, setResolution] = useState<OracleResolution | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchResolution = async () => {
    if (!resolutionId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_URL}/api/oracle-resolutions/${resolutionId}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch resolution: ${response.statusText}`);
      }

      const data = await response.json();
      setResolution(data.resolution);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch resolution');
      console.error('Error fetching resolution:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResolution();
  }, [resolutionId]);

  return {
    resolution,
    loading,
    error,
    refetch: fetchResolution,
  };
}
