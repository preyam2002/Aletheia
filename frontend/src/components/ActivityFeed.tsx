"use client";

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  TrendingUp,
  TrendingDown,
  MessageSquare,
  UserPlus,
  PlusCircle,
  Activity as ActivityIcon,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface Activity {
  _id: string;
  trader: string;
  traderUsername?: string;
  type: 'trade' | 'market_created' | 'position_closed' | 'comment' | 'follow';
  marketId?: string;
  marketStatement?: string;
  details: {
    position?: 'YES' | 'NO';
    shares?: number;
    cost?: number;
    profit?: number;
    followedUser?: string;
    commentText?: string;
  };
  timestamp: string;
  isOwnActivity: boolean;
}

interface ActivityFeedProps {
  address: string;
  limit?: number;
}

export function ActivityFeed({ address, limit = 20 }: ActivityFeedProps) {
  const router = useRouter();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadFeed();
  }, [address]);

  const loadFeed = async () => {
    try {
      setRefreshing(true);
      const res = await fetch(`${API_URL}/api/social/feed/${address}?limit=${limit}`);

      if (res.ok) {
        const data = await res.json();
        setActivities(data.activities || []);
      }
    } catch (error) {
      console.error('Error loading feed:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'trade':
        return TrendingUp;
      case 'market_created':
        return PlusCircle;
      case 'position_closed':
        return TrendingDown;
      case 'comment':
        return MessageSquare;
      case 'follow':
        return UserPlus;
      default:
        return ActivityIcon;
    }
  };

  const getActivityColor = (activity: Activity) => {
    if (activity.type === 'trade' || activity.type === 'position_closed') {
      const profit = activity.details.profit;
      if (profit !== undefined) {
        return profit >= 0 ? 'text-green-500' : 'text-red-500';
      }
    }
    return 'text-primary';
  };

  const formatActivityText = (activity: Activity) => {
    const username = activity.traderUsername || `${activity.trader.slice(0, 6)}...${activity.trader.slice(-4)}`;

    switch (activity.type) {
      case 'trade':
        return (
          <>
            <span className="font-semibold">{username}</span> bought{' '}
            <Badge variant={activity.details.position === 'YES' ? 'default' : 'secondary'} className="mx-1">
              {activity.details.position}
            </Badge>
            {activity.details.shares?.toFixed(2)} shares
          </>
        );
      case 'market_created':
        return (
          <>
            <span className="font-semibold">{username}</span> created a new market
          </>
        );
      case 'position_closed':
        const profit = activity.details.profit || 0;
        return (
          <>
            <span className="font-semibold">{username}</span> closed position with{' '}
            <span className={profit >= 0 ? 'text-green-500 font-semibold' : 'text-red-500 font-semibold'}>
              {profit >= 0 ? '+' : ''}{profit.toFixed(2)} SUI
            </span>
          </>
        );
      case 'comment':
        return (
          <>
            <span className="font-semibold">{username}</span> commented on a market
          </>
        );
      case 'follow':
        return (
          <>
            <span className="font-semibold">{username}</span> followed a trader
          </>
        );
      default:
        return (
          <>
            <span className="font-semibold">{username}</span> performed an action
          </>
        );
    }
  };

  const formatTimeAgo = (timestamp: string) => {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now.getTime() - then.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ActivityIcon className="h-5 w-5 text-primary" />
            Activity Feed
          </CardTitle>
          <Button
            size="sm"
            variant="ghost"
            onClick={loadFeed}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">
            Loading activities...
          </div>
        ) : activities.length === 0 ? (
          <div className="text-center py-8">
            <ActivityIcon className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No recent activity</p>
            <p className="text-sm text-muted-foreground mt-2">
              Follow traders to see their activity here
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activities.map((activity, idx) => {
              const Icon = getActivityIcon(activity.type);
              const color = getActivityColor(activity);

              return (
                <motion.div
                  key={activity._id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="flex items-start gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/30 transition-all group"
                >
                  {/* Icon */}
                  <div className={`p-2 rounded-full bg-muted ${color}`}>
                    <Icon className="h-4 w-4" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm mb-1">
                      {formatActivityText(activity)}
                    </p>

                    {activity.marketStatement && (
                      <p className="text-xs text-muted-foreground mb-2 truncate">
                        {activity.marketStatement}
                      </p>
                    )}

                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatTimeAgo(activity.timestamp)}</span>
                      {activity.isOwnActivity && (
                        <Badge variant="outline" className="text-xs">You</Badge>
                      )}
                    </div>
                  </div>

                  {/* Action */}
                  {activity.marketId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => router.push(`/graph/${activity.marketId}`)}
                    >
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
