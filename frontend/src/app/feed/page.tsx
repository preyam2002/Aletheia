'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Activity, TrendingUp, TrendingDown, Users, RefreshCw, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { useActivityNotifications } from '@/hooks/useActivityNotifications';
import { Logo } from '@/components/Logo';
import Link from 'next/link';

interface ActivityItem {
  _id: string;
  trader: string;
  type: string;
  details: any;
  timestamp: number;
  traderUsername?: string;
  isOwnActivity: boolean;
  marketId?: string;
  marketStatement?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface RecommendedMarket {
  marketId: string;
  tradeCount: number;
  traderCount: number;
}

export default function FeedPage() {
  const account = useCurrentAccount();
  const { markAsRead } = useActivityNotifications();
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [recommendedMarkets, setRecommendedMarkets] = useState<RecommendedMarket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  // Set page title
  useEffect(() => {
    document.title = 'Activity Feed | Aletheia';
  }, []);

  useEffect(() => {
    if (account?.address) {
      fetchFeed();
      fetchRecommendedMarkets();
      // Mark activities as read when visiting feed
      markAsRead();
    }
  }, [account?.address]);

  const fetchFeed = async (skip = 0) => {
    if (!account?.address) return;

    try {
      setLoading(skip === 0);
      setRefreshing(skip > 0);

      const response = await fetch(
        `${API_URL}/social/feed/${account.address}?limit=20&skip=${skip}`
      );
      const data = await response.json();

      if (skip === 0) {
        setActivities(data.activities || []);
      } else {
        setActivities(prev => [...prev, ...(data.activities || [])]);
      }

      setHasMore(data.hasMore || false);
    } catch (error) {
      console.error('Error fetching feed:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchRecommendedMarkets = async () => {
    if (!account?.address) return;

    try {
      const response = await fetch(
        `${API_URL}/social/recommended-markets/${account.address}?limit=5`
      );
      const data = await response.json();
      setRecommendedMarkets(data.markets || []);
    } catch (error) {
      console.error('Error fetching recommended markets:', error);
    }
  };

  const handleRefresh = () => {
    fetchFeed(0);
    fetchRecommendedMarkets();
  };

  const handleLoadMore = () => {
    fetchFeed(activities.length);
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = Date.now();
    const diff = now - timestamp;

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  };

  const renderActivity = (activity: ActivityItem) => {
    const { type, details, trader, traderUsername, isOwnActivity, timestamp, marketId, marketStatement } = activity;

    let icon = <Activity className="h-5 w-5" />;
    let title = '';
    let description = '';
    let color = 'text-primary';

    switch (type) {
      case 'trade':
        icon = details.position === 'YES' ?
          <TrendingUp className="h-5 w-5 text-green-500" /> :
          <TrendingDown className="h-5 w-5 text-red-500" />;
        color = details.position === 'YES' ? 'text-green-500' : 'text-red-500';
        title = `${isOwnActivity ? 'You' : traderUsername || trader.slice(0, 8)} bought ${details.position || 'shares'}`;
        description = marketStatement || `${(details.shares || 0).toFixed(2)} shares`;
        break;

      case 'follow':
        icon = <Users className="h-5 w-5 text-blue-500" />;
        color = 'text-blue-500';
        title = `${isOwnActivity ? 'You' : traderUsername || trader.slice(0, 8)} followed a trader`;
        description = details.followedUser?.slice(0, 12) + '...';
        break;

      case 'market_created':
        icon = <Activity className="h-5 w-5 text-purple-500" />;
        color = 'text-purple-500';
        title = `${isOwnActivity ? 'You' : traderUsername || trader.slice(0, 8)} created a market`;
        description = marketStatement || details.statement?.slice(0, 60) + '...';
        break;

      default:
        title = `${isOwnActivity ? 'You' : traderUsername || trader.slice(0, 8)} had activity`;
        description = JSON.stringify(details).slice(0, 60);
    }

    return (
      <motion.div
        key={activity._id}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <Card className="glassmorphic hover:border-primary/30 transition-all">
          <CardContent className="p-4">
            <div className="flex items-start gap-4">
              <div className={`p-2 rounded-full bg-accent/20 ${color}`}>
                {icon}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm mb-1">{title}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {description}
                    </p>
                  </div>

                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatTime(timestamp)}
                  </span>
                </div>

                <div className="flex gap-2 mt-2">
                  {!isOwnActivity && (
                    <Link href={`/profile/${trader}`}>
                      <Button variant="link" size="sm" className="h-auto p-0 text-xs">
                        View Profile
                      </Button>
                    </Link>
                  )}
                  {marketId && (
                    <Link href={`/market/${marketId}`}>
                      <Button variant="link" size="sm" className="h-auto p-0 text-xs text-primary">
                        View Market →
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  };

  if (!account) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-4xl mx-auto">
          <Card className="glassmorphic">
            <CardContent className="p-12 text-center">
              <Activity className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Connect Your Wallet</h2>
              <p className="text-muted-foreground">
                Connect your wallet to see activity from traders you follow
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <Logo size="md" animated={true} />
              <div>
                <div className="flex items-center gap-3">
                  <Activity className="h-6 w-6 text-primary" />
                  <h1 className="text-3xl md:text-4xl font-bold gradient-text-animated">Activity Feed</h1>
                </div>
                <p className="text-base md:text-lg text-muted-foreground mt-1">
                  See what traders you follow are up to
                </p>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
              className="gap-2 flex-shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Refresh</span>
            </Button>
          </div>
        </motion.div>

        {/* Recommended Markets */}
        {recommendedMarkets.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mb-6"
          >
            <Card className="glassmorphic border-primary/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Sparkles className="h-5 w-5 text-primary" />
                  Recommended Markets
                  <Badge variant="secondary" className="ml-2">
                    Based on who you follow
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2">
                  {recommendedMarkets.map((market) => (
                    <Link key={market.marketId} href={`/market/${market.marketId}`}>
                      <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer">
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium font-mono truncate mb-2">
                                {market.marketId.slice(0, 12)}...{market.marketId.slice(-8)}
                              </p>
                              <div className="flex gap-3 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Users className="h-3 w-3" />
                                  {market.traderCount} {market.traderCount === 1 ? 'trader' : 'traders'}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Activity className="h-3 w-3" />
                                  {market.tradeCount} {market.tradeCount === 1 ? 'trade' : 'trades'}
                                </span>
                              </div>
                            </div>
                            <Badge variant="outline" className="ml-2">
                              Hot
                            </Badge>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Activity List */}
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <p className="text-muted-foreground mt-4">Loading feed...</p>
          </div>
        ) : activities.length === 0 ? (
          <Card className="glassmorphic">
            <CardContent className="p-12 text-center">
              <Activity className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">No Activity Yet</h2>
              <p className="text-muted-foreground mb-4">
                Follow some traders to see their activity here
              </p>
              <Link href="/traders">
                <Button>Find Traders to Follow</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {activities.map(renderActivity)}

            {hasMore && (
              <div className="text-center pt-4">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  disabled={refreshing}
                >
                  {refreshing ? 'Loading...' : 'Load More'}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
