'use client';

import { useQuery } from '@tanstack/react-query';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

async function checkHealth() {
  const res = await fetch(`${API_URL}/api/health`);
  return res.ok;
}

export function ConnectionStatus() {
  const { data: isConnected, isLoading, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: checkHealth,
    refetchInterval: 10000,
    retry: 1,
  });

  const connected = isConnected ?? false;

  return (
    <div
      className={cn(
        'fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium transition-all',
        'lg:bottom-auto lg:top-4',
        connected
          ? 'bg-chart-2/20 text-chart-2 border border-chart-2/30'
          : 'bg-gray-500/20 text-gray-400 border border-gray-500/30'
      )}
    >
      {isLoading ? (
        <>
          <RefreshCw className="h-3 w-3 animate-spin" />
        </>
      ) : connected ? (
        <>
          <Wifi className="h-3 w-3" />
        </>
      ) : (
        <>
          <WifiOff className="h-3 w-3" />
          <span>Offline</span>
        </>
      )}
    </div>
  );
}
