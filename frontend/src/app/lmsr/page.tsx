'use client';

import { WalletButton } from '@/components/WalletButton';
import { LMSRCreateMarketForm } from '@/components/LMSRCreateMarketForm';
import { MarketDiscovery } from '@/components/MarketDiscovery';
import { LiveActivityFeed } from '@/components/LiveActivityFeed';
import { useLMSRMarkets } from '@/hooks/useLMSRMarkets';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

export default function LMSRPage() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const { markets, loading, error, refetch } = useLMSRMarkets();

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
            <div>
              <h1 className="text-4xl md:text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
                Aletheia Markets
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground">
                Prediction Markets with Bounded Loss
              </p>
            </div>
            <WalletButton />
          </div>

          <div className="grid gap-4 md:gap-6 md:grid-cols-3 mb-8">
            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Bounded Loss</CardTitle>
                <CardDescription>
                  Maximum loss is predictable: b × ln(2) ≈ 0.693b
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Auto-Balanced Prices</CardTitle>
                <CardDescription>
                  P(YES) + P(NO) = 100% always, no arbitrage needed
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Real-Time Tracking</CardTitle>
                <CardDescription>
                  Probability graphs and trade history
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          <div className="text-center">
            <Button
              onClick={() => setShowCreateForm(!showCreateForm)}
              size="lg"
              className="min-h-12"
            >
              {showCreateForm ? 'Hide Form' : 'Create New LMSR Market'}
            </Button>
          </div>
        </header>

        {showCreateForm && (
          <div className="mb-12">
            <LMSRCreateMarketForm />
          </div>
        )}

        {loading ? (
          <Card className="glassmorphic">
            <CardContent className="flex items-center justify-center py-12">
              <div className="flex flex-col items-center gap-4">
                <Spinner size="lg" />
                <p className="text-muted-foreground">
                  Loading markets from blockchain...
                </p>
              </div>
            </CardContent>
          </Card>
        ) : error ? (
          <Card className="glassmorphic border-destructive/50">
            <CardContent className="text-center py-12">
              <p className="text-destructive mb-4">{error}</p>
              <Button onClick={refetch} variant="outline">
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr,380px]">
            <div>
              <MarketDiscovery markets={markets} onRefresh={refetch} />
            </div>
            <div className="lg:sticky lg:top-4 lg:self-start">
              <LiveActivityFeed />
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
