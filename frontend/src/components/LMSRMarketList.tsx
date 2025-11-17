'use client';

import { useState, useMemo } from 'react';
import { LMSRMarketCard } from './LMSRMarketCard';
import { YieldingMarketCard } from './YieldingMarketCard';
import { MultiOutcomeMarketCard } from './MultiOutcomeMarketCard';
import { useLMSRMarkets } from '@/hooks/useLMSRMarkets';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Spinner } from '@/components/ui/spinner';

type FilterType = 'all' | 'active' | 'resolved';

export function LMSRMarketList() {
  const { markets, loading, error, refetch } = useLMSRMarkets();
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const filteredMarkets = useMemo(() => {
    let filtered = markets;

    // Apply status filter
    if (filter === 'active') {
      filtered = filtered.filter((m) => !m.isResolved && Date.now() < m.closeTime);
    } else if (filter === 'resolved') {
      filtered = filtered.filter((m) => m.isResolved);
    }

    // Apply search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((m) =>
        m.statement.toLowerCase().includes(query)
      );
    }

    return [...filtered].sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );
  }, [markets, filter, searchQuery]);

  if (loading) {
    return (
      <div>
        <h2 className="text-2xl font-bold mb-6">Prediction Markets</h2>
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <div className="flex flex-col items-center gap-4">
              <Spinner size="lg" />
              <p className="text-muted-foreground">
                Loading markets from blockchain...
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h2 className="text-2xl font-bold mb-6">Prediction Markets</h2>
        <Card className="glassmorphic border-destructive/50">
          <CardContent className="text-center py-12">
            <p className="text-destructive mb-4">{error}</p>
            <Button onClick={refetch} variant="outline">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <h2 className="text-2xl font-bold">Prediction Markets</h2>
        <Button
          onClick={async () => {
            setIsRefreshing(true);
            await refetch();
            setIsRefreshing(false);
          }}
          variant="outline"
          size="sm"
          disabled={isRefreshing || loading}
        >
          {isRefreshing || loading ? (
            <span className="flex items-center gap-2">
              <Spinner size="sm" />
              Refreshing...
            </span>
          ) : (
            'Refresh'
          )}
        </Button>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        {/* Search */}
        <div>
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search markets..."
            className="w-full"
          />
        </div>

        {/* Filter buttons */}
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as FilterType)}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">All ({markets.length})</TabsTrigger>
            <TabsTrigger value="active">
              Active (
              {markets.filter((m) => !m.isResolved && Date.now() < m.closeTime).length}
              )
            </TabsTrigger>
            <TabsTrigger value="resolved">
              Resolved ({markets.filter((m) => m.isResolved).length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filteredMarkets.map((market) => {
          // Render appropriate card based on market type
          const marketType = (market as any).marketType || 'binary';

          if (marketType === 'yielding') {
            // Yielding market card with APR display
            return (
              <YieldingMarketCard
                key={market.id}
                market={{
                  marketId: market.id,
                  statement: market.statement,
                  closeTime: market.closeTime,
                  isResolved: market.isResolved,
                  outcome: market.outcome,
                  probabilityYes: market.probabilityYes || 5000,
                  duration: (market as any).duration || 30,
                  estimatedYield: (market as any).estimatedYield || 5,
                }}
              />
            );
          } else if (marketType === 'multi-outcome') {
            // Multi-outcome market card
            return (
              <MultiOutcomeMarketCard
                key={market.id}
                market={{
                  marketId: market.id,
                  statement: market.statement,
                  creator: market.creator,
                  outcomes: (market as any).outcomes || [],
                  outcomeCount: (market as any).outcomeCount || (market as any).outcomes?.length || 0,
                  closeTime: market.closeTime,
                  isResolved: market.isResolved,
                  winningOutcomeIndex: (market as any).winningOutcomeIndex,
                  marketType: 'multi-outcome',
                }}
              />
            );
          } else {
            // Default binary LMSR market card
            return <LMSRMarketCard key={market.id} market={market} onRefresh={refetch} />;
          }
        })}
      </div>

      {filteredMarkets.length === 0 && markets.length > 0 && (
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <p className="text-muted-foreground mb-2">
              No markets match your filters.
            </p>
            <Button
              onClick={() => {
                setSearchQuery('');
                setFilter('all');
              }}
              variant="link"
              size="sm"
            >
              Clear filters
            </Button>
          </CardContent>
        </Card>
      )}

      {markets.length === 0 && (
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <p className="text-muted-foreground mb-2">
              No LMSR markets yet. Create the first one!
            </p>
            <p className="text-sm text-muted-foreground">
              Markets will appear here after deployment and creation.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
