"use client";

import { useState, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { FollowButton } from '@/components/FollowButton';
import { ActivityFeed } from '@/components/ActivityFeed';
import { Users, TrendingUp, Trophy, Activity } from 'lucide-react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface TopTrader {
  address: string;
  username?: string;
  followersCount: number;
  totalTrades: number;
}

export default function SocialPage() {
  const account = useCurrentAccount();
  const router = useRouter();
  const [topTraders, setTopTraders] = useState<TopTrader[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTopTraders();
  }, []);

  const loadTopTraders = async () => {
    try {
      const res = await fetch(`${API_URL}/api/social/top-traders?limit=10`);

      if (res.ok) {
        const data = await res.json();
        setTopTraders(data.topTraders || []);
      }
    } catch (error) {
      console.error('Error loading top traders:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-4xl font-bold gradient-text-animated mb-2">
            Social Trading
          </h1>
          <p className="text-muted-foreground">
            Follow top traders and see their activity
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Top Traders */}
          <div className="lg:col-span-1">
            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-yellow-500" />
                  Top Traders
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading traders...
                  </div>
                ) : topTraders.length === 0 ? (
                  <div className="text-center py-8">
                    <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No traders found</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {topTraders.map((trader, idx) => (
                      <motion.div
                        key={trader.address}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/30 transition-all cursor-pointer"
                        onClick={() => router.push(`/trader/${trader.address}`)}
                      >
                        {/* Rank */}
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-muted text-sm font-bold">
                          {idx + 1}
                        </div>

                        {/* Avatar */}
                        <Avatar className="h-10 w-10">
                          <AvatarFallback>
                            {trader.username?.slice(0, 2).toUpperCase() ||
                              trader.address.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold truncate">
                            {trader.username || `${trader.address.slice(0, 6)}...${trader.address.slice(-4)}`}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {trader.followersCount}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <TrendingUp className="h-3 w-3" />
                              {trader.totalTrades} trades
                            </span>
                          </div>
                        </div>

                        {/* Follow Button */}
                        <div onClick={(e) => e.stopPropagation()}>
                          <FollowButton
                            targetAddress={trader.address}
                            onFollowChange={loadTopTraders}
                          />
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Activity Feed */}
          <div className="lg:col-span-2">
            {account?.address ? (
              <ActivityFeed address={account.address} limit={30} />
            ) : (
              <Card className="glassmorphic">
                <CardContent className="pt-6 text-center py-12">
                  <Activity className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Connect Your Wallet</h3>
                  <p className="text-sm text-muted-foreground">
                    Connect your wallet to see your personalized activity feed
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
