'use client';

import { useMemo, useEffect, useState } from 'react';
import { LMSRMarketCard } from './LMSRMarketCard';
import { LMSRMarket } from '@/hooks/useLMSRMarkets';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, Clock, Sparkles } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useToast } from '@/hooks/useToast';
import { MARKET_CATEGORIES } from '@/lib/categories';
import { Badge } from '@/components/ui/badge';

interface MarketDiscoveryProps {
  markets: LMSRMarket[];
  onRefresh: () => void;
}

export function MarketDiscovery({ markets, onRefresh }: MarketDiscoveryProps) {
  const { onMarketCreated, onMarketResolved } = useWebSocket();
  const { showToast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Filter markets by selected category
  const filteredMarkets = useMemo(() => {
    if (selectedCategory === 'all') return markets;
    return markets.filter((m) => m.category === selectedCategory);
  }, [markets, selectedCategory]);

  // Listen for new markets and resolutions
  useEffect(() => {
    const unsubscribeCreated = onMarketCreated((event) => {
      showToast(`New market created!`, 'success');
      // Refresh market list
      setTimeout(() => onRefresh(), 1000);
    });

    const unsubscribeResolved = onMarketResolved((event) => {
      showToast(
        `Market resolved as ${event.data.outcome ? 'YES' : 'NO'}`,
        'info'
      );
      // Refresh market list
      setTimeout(() => onRefresh(), 1000);
    });

    return () => {
      unsubscribeCreated();
      unsubscribeResolved();
    };
  }, [onMarketCreated, onMarketResolved, onRefresh, showToast]);

  // Calculate trending markets (those with recent activity and high probability changes)
  const trendingMarkets = useMemo(() => {
    return filteredMarkets
      .filter((m) => !m.isResolved && Date.now() < m.closeTime)
      .slice(0, 6); // For now, just show first 6 active markets
  }, [filteredMarkets]);

  // Markets ending soon (within 24 hours)
  const endingSoonMarkets = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    return filteredMarkets
      .filter(
        (m) =>
          !m.isResolved &&
          m.closeTime > now &&
          m.closeTime - now < oneDayMs
      )
      .sort((a, b) => a.closeTime - b.closeTime)
      .slice(0, 6);
  }, [filteredMarkets]);

  // New markets (created in last 7 days)
  const newMarkets = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return filteredMarkets
      .filter((m) => m.createdAt && m.createdAt > sevenDaysAgo)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 6);
  }, [filteredMarkets]);

  // Active markets
  const activeMarkets = useMemo(() => {
    return filteredMarkets.filter((m) => !m.isResolved && Date.now() < m.closeTime);
  }, [filteredMarkets]);

  return (
    <div className="space-y-8">
      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="glassmorphic">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Markets</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeMarkets.length}</div>
            <p className="text-xs text-muted-foreground">Open for trading</p>
          </CardContent>
        </Card>

        <Card className="glassmorphic">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Ending Soon</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{endingSoonMarkets.length}</div>
            <p className="text-xs text-muted-foreground">Within 24 hours</p>
          </CardContent>
        </Card>

        <Card className="glassmorphic">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">New Markets</CardTitle>
            <Sparkles className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{newMarkets.length}</div>
            <p className="text-xs text-muted-foreground">Last 7 days</p>
          </CardContent>
        </Card>
      </div>

      {/* Category Filters */}
      <Card className="glassmorphic">
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-2">
            <Badge
              variant={selectedCategory === 'all' ? 'default' : 'outline'}
              className="cursor-pointer"
              onClick={() => setSelectedCategory('all')}
            >
              All Categories
            </Badge>
            {MARKET_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <Badge
                  key={cat.id}
                  variant={selectedCategory === cat.id ? 'default' : 'outline'}
                  className={`cursor-pointer ${
                    selectedCategory === cat.id ? cat.bgColor + ' ' + cat.color : ''
                  }`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  <Icon className="h-3 w-3 mr-1" />
                  {cat.label}
                </Badge>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Market Categories */}
      <Tabs defaultValue="trending" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="trending">
            <TrendingUp className="h-4 w-4 mr-2" />
            Trending
          </TabsTrigger>
          <TabsTrigger value="ending">
            <Clock className="h-4 w-4 mr-2" />
            Ending Soon
          </TabsTrigger>
          <TabsTrigger value="new">
            <Sparkles className="h-4 w-4 mr-2" />
            New
          </TabsTrigger>
        </TabsList>

        <TabsContent value="trending" className="mt-6">
          {trendingMarkets.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {trendingMarkets.map((market) => (
                <LMSRMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </div>
          ) : (
            <Card className="glassmorphic">
              <CardContent className="text-center py-12">
                <p className="text-muted-foreground">
                  No trending markets at the moment
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="ending" className="mt-6">
          {endingSoonMarkets.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {endingSoonMarkets.map((market) => (
                <LMSRMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </div>
          ) : (
            <Card className="glassmorphic">
              <CardContent className="text-center py-12">
                <p className="text-muted-foreground">
                  No markets ending soon
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="new" className="mt-6">
          {newMarkets.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {newMarkets.map((market) => (
                <LMSRMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </div>
          ) : (
            <Card className="glassmorphic">
              <CardContent className="text-center py-12">
                <p className="text-muted-foreground">
                  No new markets in the last 7 days
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
