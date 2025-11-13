'use client';

import { WalletButton } from '@/components/WalletButton';
import { LMSRCreateMarketForm } from '@/components/LMSRCreateMarketForm';
import { LMSRMarketList } from '@/components/LMSRMarketList';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function LMSRPage() {
  const [showCreateForm, setShowCreateForm] = useState(false);

  return (
    <main className="min-h-screen p-8 ml-64">
      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
                Aletheia LMSR
              </h1>
              <p className="text-xl text-muted-foreground">
                Prediction Markets with Bounded Loss
              </p>
            </div>
            <WalletButton />
          </div>

          <div className="grid gap-6 md:grid-cols-3 mb-8">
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

        <LMSRMarketList />
      </div>
    </main>
  );
}
