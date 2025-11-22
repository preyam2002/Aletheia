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
import { SearchInput } from './SearchInput';
import { FilterTabs } from './FilterTabs';
import { CardGrid } from './CardGrid';
import { StatCard } from './StatCard';
import { IconButton } from './IconButton';
import { EmptyState } from './EmptyState';

interface MarketDiscoveryProps {
  markets: Market[];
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
            <SearchInput
              placeholder="Search markets by statement or creator..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              showClearButton
              onClear={() => setSearchQuery('')}
            />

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
              <IconButton
                icon={X}
                label={`Clear (${activeFiltersCount})`}
                onClick={clearFilters}
                variant="outline"
                className="w-full md:w-auto"
              />
            )}
          </div>
        </CardContent>
      </Card>

      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Active Markets"
          value={activeMarkets.length}
          icon={TrendingUp}
          className="glassmorphic"
        />
        <StatCard
          label="Ending Soon"
          value={endingSoonMarkets.length}
          icon={Clock}
          className="glassmorphic"
        />
        <StatCard
          label="New Markets"
          value={newMarkets.length}
          icon={Sparkles}
          className="glassmorphic"
        />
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
            <CardGrid columns={{ default: 1, md: 2, lg: 3 }} gap={6}>
              {filteredMarkets.map((market) => (
                <BinaryMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title={
                searchQuery || selectedCategories.length > 0
                  ? 'No markets match your search criteria'
                  : 'No markets available'
              }
              actionLabel={searchQuery || selectedCategories.length > 0 ? "Clear Filters" : undefined}
              onAction={searchQuery || selectedCategories.length > 0 ? clearFilters : undefined}
            />
          )}
        </TabsContent>

        <TabsContent value="favorites" className="mt-6">
          {favoriteMarkets.length > 0 ? (
            <CardGrid columns={{ default: 1, md: 2, lg: 3 }} gap={6}>
              {favoriteMarkets.map((market) => (
                <BinaryMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              icon={Star}
              title="No saved markets yet"
              message="Click the star icon on any market to save it here"
            />
          )}
        </TabsContent>

        <TabsContent value="trending" className="mt-6">
          {trendingMarkets.length > 0 ? (
            <CardGrid columns={{ default: 1, md: 2, lg: 3 }} gap={6}>
              {trendingMarkets.map((market) => (
                <BinaryMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title="No trending markets at the moment"
            />
          )}
        </TabsContent>

        <TabsContent value="ending" className="mt-6">
          {endingSoonMarkets.length > 0 ? (
            <CardGrid columns={{ default: 1, md: 2, lg: 3 }} gap={6}>
              {endingSoonMarkets.map((market) => (
                <BinaryMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title="No markets ending soon"
            />
          )}
        </TabsContent>

        <TabsContent value="new" className="mt-6">
          {newMarkets.length > 0 ? (
            <CardGrid columns={{ default: 1, md: 2, lg: 3 }} gap={6}>
              {newMarkets.map((market) => (
                <BinaryMarketCard
                  key={market.id}
                  market={market}
                  onRefresh={onRefresh}
                />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title="No new markets in the last 7 days"
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
