import { useQuery } from '@tanstack/react-query';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

export interface ActivityEvent {
  type: 'trade_executed';
  marketId: string;
  trader: string;
  side: 'yes' | 'no';
  amount: number;
  newProbability: number;
  timestamp: number;
  market?: {
    statement: string;
    category?: string;
  };
}

interface ActivityResponse {
  events: ActivityEvent[];
  timestamp: number;
}

async function fetchActivity(since?: number, marketId?: string): Promise<ActivityResponse> {
  const params = new URLSearchParams();
  if (since) params.set('since', since.toString());
  if (marketId) params.set('marketId', marketId);
  params.set('limit', '20');

  const res = await fetch(`${API_URL}/api/activity?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Failed to fetch activity');
  }
  return res.json();
}

export function useActivityPolling(marketId?: string, enabled = true) {
  const { data, isLoading, error, refetch } = useQuery<ActivityResponse>({
    queryKey: ['activity', marketId],
    queryFn: () => fetchActivity(undefined, marketId),
    enabled,
    refetchInterval: 5000,
    staleTime: 2000,
  });

  return {
    events: data?.events || [],
    latestTimestamp: data?.timestamp,
    isLoading,
    error,
    refetch,
  };
}

export function useMarketUpdates(marketId: string, enabled = true) {
  const { data, isLoading, error, refetch } = useQuery<ActivityResponse>({
    queryKey: ['market-updates', marketId],
    queryFn: () => fetchActivity(undefined, marketId),
    enabled,
    refetchInterval: 3000,
    staleTime: 1000,
  });

  return {
    events: data?.events || [],
    latestTimestamp: data?.timestamp,
    isLoading,
    error,
    refetch,
  };
}
