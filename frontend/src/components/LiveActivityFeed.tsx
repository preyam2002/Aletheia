'use client';

import { useWebSocket, ActivityEvent } from '@/hooks/useWebSocket';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, Sparkles, CheckCircle, Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';

const iconMap = {
  trade: TrendingUp,
  market: Sparkles,
  resolution: CheckCircle,
};

export function LiveActivityFeed() {
  const { connected, activityFeed } = useWebSocket();

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Live Activity
          </CardTitle>
          <Badge
            variant={connected ? 'default' : 'secondary'}
            className={connected ? 'bg-green-500/20 text-green-400' : ''}
          >
            {connected ? (
              <>
                <Wifi className="h-3 w-3 mr-1" />
                Live
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3 mr-1" />
                Offline
              </>
            )}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        {activityFeed.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Sparkles className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Waiting for activity...</p>
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {activityFeed.map((event) => {
              const Icon = iconMap[event.icon];
              const timeAgo = formatDistanceToNow(new Date(event.timestamp), {
                addSuffix: true,
              });

              return (
                <div
                  key={event.id}
                  className="flex items-start gap-3 p-3 rounded-lg bg-gray-800/30 hover:bg-gray-800/50 transition-colors"
                >
                  <div className="mt-0.5">
                    <Icon className="h-4 w-4 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground">{event.message}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-muted-foreground">
                        {timeAgo}
                      </span>
                      {event.marketId && (
                        <Link
                          href={`/graph/${event.marketId}`}
                          className="text-xs text-blue-400 hover:text-blue-300 hover:underline"
                        >
                          View Market →
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
