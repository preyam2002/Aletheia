'use client';

import { useMemo, useEffect, useState } from 'react';
import { BinaryMarketCard } from './BinaryMarketCard';
import { Market } from '@/hooks/useMarkets';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, Clock, Sparkles, Search, X, SlidersHorizontal, Star } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useToast } from '@/hooks/useToast';
import { MARKET_CATEGORIES } from '@/lib/categories';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFavoriteMarkets } from '@/hooks/useFavoriteMarkets';

interface MarketDiscoveryProps {
  markets: LMSRMarket[];
  onRefresh: () => void;
}

export function MarketDiscovery({ markets, onRefresh }: MarketDiscoveryProps) {
  const { onMarketCreated, onMarketResolved } = useWebSocket();
  const { showToast } = useToast();
  const { favorites } = useFavoriteMarkets();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('newest');

  // Toggle category selection (multi-select)
  const toggleCategory = (categoryId: string) => {
    setSelectedCategories((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  // Clear all filters
  const clearFilters = () => {
    setSelectedCategories([]);
    setSearchQuery('');
    setSortBy('newest');
  };

  // Filter and search markets
  const filteredMarkets = useMemo(() => {
    let result = markets;

    // Category filter
    if (selectedCategories.length > 0) {
      result = result.filter((m) => selectedCategories.includes(m.category || 'other'));
    }

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter((m) =>
        m.statement.toLowerCase().includes(query) ||
        m.creator.toLowerCase().includes(query)
      );
    }

    // Sort
    switch (sortBy) {
      case 'newest':
        result = [...result].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        break;
      case 'oldest':
        result = [...result].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        break;
      case 'ending-soon':
        result = [...result]
          .filter((m) => !m.isResolved && Date.now() < m.closeTime)
          .sort((a, b) => a.closeTime - b.closeTime);
        break;
      case 'most-active':
        result = [...result].sort((a, b) => (b.qYes + b.qNo) - (a.qYes + a.qNo));
        break;
      case 'high-probability':
        result = [...result].sort((a, b) => b.probabilityYes - a.probabilityYes);
        break;
      case 'low-probability':
        result = [...result].sort((a, b) => a.probabilityYes - b.probabilityYes);
        break;
    }

    return result;
  }, [markets, selectedCategories, searchQuery, sortBy]);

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

  // Favorite markets
  const favoriteMarkets = useMemo(() => {
    return markets.filter((m) => favorites.includes(m.id));
  }, [markets, favorites]);

  // Count active filters
  const activeFiltersCount = selectedCategories.length + (searchQuery ? 1 : 0);

  return (
    <div className="space-y-8">
      {/* Search and Sort */}
      <Card className="glassmorphic">
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search markets by statement or creator..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-10"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Sort */}
            <div className="w-full md:w-64">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger>
                  <SlidersHorizontal className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                  <SelectItem value="ending-soon">Ending Soon</SelectItem>
                  <SelectItem value="most-active">Most Active</SelectItem>
                  <SelectItem value="high-probability">High Probability</SelectItem>
                  <SelectItem value="low-probability">Low Probability</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters */}
            {activeFiltersCount > 0 && (
              <Button
                variant="outline"
                onClick={clearFilters}
                className="w-full md:w-auto"
              >
                <X className="h-4 w-4 mr-2" />
                Clear ({activeFiltersCount})
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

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
          <div className="space-y-2">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-medium">Filter by Category</h3>
              {selectedCategories.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {selectedCategories.length} selected
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {MARKET_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = selectedCategories.includes(cat.id);
                return (
                  <Badge
                    key={cat.id}
                    variant={isSelected ? 'default' : 'outline'}
                    className={`cursor-pointer transition-all ${
                      isSelected ? cat.bgColor + ' ' + cat.color : ''
                    }`}
                    onClick={() => toggleCategory(cat.id)}
                  >
                    <Icon className="h-3 w-3 mr-1" />
                    {cat.label}
                    {isSelected && <X className="h-3 w-3 ml-1" />}
                  </Badge>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results Summary */}
      {(searchQuery || selectedCategories.length > 0) && (
        <div className="text-sm text-muted-foreground">
          Showing {filteredMarkets.length} of {markets.length} markets
          {searchQuery && ` matching "${searchQuery}"`}
          {selectedCategories.length > 0 && ` in ${selectedCategories.length} categor${selectedCategories.length === 1 ? 'y' : 'ies'}`}
        </div>
      )}

      {/* Market Categories */}
      <Tabs defaultValue="all" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="all">
            All ({filteredMarkets.length})
          </TabsTrigger>
          <TabsTrigger value="favorites">
            <Star className="h-4 w-4 mr-2" />
            Saved ({favoriteMarkets.length})
          </TabsTrigger>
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

        <TabsContent value="all" className="mt-6">
          {filteredMarkets.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredMarkets.map((market) => (
                <BinaryMarketCard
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
                  {searchQuery || selectedCategories.length > 0
                    ? 'No markets match your search criteria'
                    : 'No markets available'}
                </p>
                {(searchQuery || selectedCategories.length > 0) && (
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                    className="mt-4"
                  >
                    Clear Filters
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="favorites" className="mt-6">
          {favoriteMarkets.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {favoriteMarkets.map((market) => (
                <BinaryMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </div>
          ) : (
            <Card className="glassmorphic">
              <CardContent className="text-center py-12">
                <Star className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground mb-2">No saved markets yet</p>
                <p className="text-sm text-muted-foreground">
                  Click the star icon on any market to save it here
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="trending" className="mt-6">
          {trendingMarkets.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {trendingMarkets.map((market) => (
                <BinaryMarketCard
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
                <BinaryMarketCard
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
                <BinaryMarketCard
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
