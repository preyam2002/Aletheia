'use client';

import { useWebSocket } from '@/hooks/useWebSocket';
import { Wifi, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ConnectionStatus() {
  const { connected } = useWebSocket();

  return (
    <div
      className={cn(
        'cyber-mono fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 text-xs font-bold uppercase transition-all backdrop-blur-xl',
        'lg:bottom-auto lg:top-4',
        connected
          ? 'bg-black/80 text-green-400 border-2 border-green-400 shadow-[0_0_10px_#00ff00,inset_0_0_5px_#00ff00]'
          : 'bg-black/80 text-cyan-400/40 border-2 border-cyan-400/30'
      )}
    >
      {connected ? (
        <>
          <Wifi className="h-3 w-3 terminal-cursor" />
          <span>&gt; LIVE</span>
        </>
      ) : (
        <>
          <WifiOff className="h-3 w-3" />
          <span>&gt; OFFLINE</span>
        </>
      )}
    </div>
  );
}
