'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Lock, Shield, Key } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import SealedTradeForm from '../../components/SealedTradeForm';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4001';

interface SealedMarket {
  marketId: string;
  statement: string;
  category: string;
  currentProbability: number;
  totalVolume: number;
  liquidityParam: number;
  endTime: number;
  isResolved: boolean;
  outcome?: boolean;
  privacyMode: string;
  sealThreshold?: number;
  tradeCount: number;
}

export default function SealedMarketsPage() {
  const [markets, setMarkets] = useState<SealedMarket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMarket, setSelectedMarket] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'resolved'>('active');

  useEffect(() => {
    fetchSealedMarkets();
  }, [filter]);

  const fetchSealedMarkets = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/sealed-markets?status=${filter}&limit=50`
      );
      const data = await response.json();
      setMarkets(data.markets || []);
    } catch (error) {
      console.error('Error fetching sealed markets:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>

        {/* Privacy notice */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <div className="p-3 border-4 border-foreground">
                <Shield className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h3 className="brutalist-title text-xl mb-2">
                  WHAT ARE SEALED MARKETS?
                </h3>
                <p className="brutalist-mono text-sm uppercase">
                  Sealed markets use SEAL (Sui Encrypted Archive Layer) to encrypt all trade details
                  on-chain. Only the market probability changes are visible - individual trader
                  positions, amounts, and sides (YES/NO) remain completely private.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Filter tabs */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <Tabs value={filter} onValueChange={(value) => setFilter(value as 'active' | 'resolved')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="active">ACTIVE MARKETS</TabsTrigger>
                <TabsTrigger value="resolved">RESOLVED MARKETS</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardContent>
        </Card>

        {/* Markets list */}
        {isLoading ? (
          <Card>
            <CardContent className="text-center py-12">
              <div className="flex flex-col items-center gap-4">
                <Spinner size="lg" />
                <p className="brutalist-mono text-xs uppercase font-bold">
                  LOADING SEALED MARKETS...
                </p>
              </div>
            </CardContent>
          </Card>
        ) : markets.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <p className="text-muted-foreground mb-4 brutalist-mono text-sm uppercase">
                NO SEALED MARKETS FOUND
              </p>
              <Link href="/create-market">
                <Button>
                  CREATE SEALED MARKET
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6">
            {markets.map((market) => (
              <Card key={market.marketId} className="hover:scale-[1.01] transition-transform">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-3 flex-wrap">
                        <Badge className="brutalist-mono text-xs">
                          <Lock className="h-3 w-3 mr-1" />
                          SEALED
                        </Badge>
                        <Badge variant="outline" className="brutalist-mono text-xs">
                          {market.category}
                        </Badge>
                        {market.sealThreshold && (
                          <Badge variant="outline" className="brutalist-mono text-xs">
                            THRESHOLD: {market.sealThreshold}
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="mb-3">{market.statement}</CardTitle>
                      <div className="flex items-center gap-4 brutalist-mono text-xs uppercase flex-wrap">
                        <span>📊 {market.currentProbability.toFixed(1)}% YES</span>
                        <span>
                          💰 {(market.totalVolume / 1_000_000_000).toFixed(2)} SUI VOLUME
                        </span>
                        <span>📝 {market.tradeCount} TRADES</span>
                        {!market.isResolved && (
                          <span>
                            ⏰ ENDS {new Date(market.endTime).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Probability bar */}
                    <div className="ml-4 w-32">
                      <div className="h-4 border-4 border-foreground overflow-hidden">
                        <div
                          className="h-full bg-foreground"
                          style={{ width: `${market.currentProbability}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs mt-1 brutalist-mono uppercase">
                        <span>NO</span>
                        <span>YES</span>
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  {/* Resolved outcome */}
                  {market.isResolved && (
                    <div className="mb-4 p-4 border-4 border-foreground">
                      <p className="brutalist-mono text-sm uppercase font-bold">
                        RESOLVED:{' '}
                        <span className={market.outcome ? 'text-success' : 'text-destructive'}>
                          {market.outcome ? 'YES' : 'NO'}
                        </span>
                      </p>
                    </div>
                  )}

                  {/* Trade form (for active markets) */}
                  {!market.isResolved && selectedMarket === market.marketId ? (
                    <div className="mt-4 border-t-4 border-foreground pt-4">
                      <SealedTradeForm
                        marketId={market.marketId}
                        currentProbability={market.currentProbability}
                        liquidityParam={market.liquidityParam}
                      />
                    </div>
                  ) : (
                    !market.isResolved && (
                      <Button
                        onClick={() =>
                          setSelectedMarket(
                            selectedMarket === market.marketId ? null : market.marketId
                          )
                        }
                        variant="outline"
                        className="mt-4"
                      >
                        {selectedMarket === market.marketId ? 'HIDE' : 'TRADE PRIVATELY'}
                      </Button>
                    )
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* How SEAL works */}
        <Card className="mt-12">
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              <Key className="h-6 w-6" />
              HOW SEAL ENCRYPTION WORKS
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[
                {
                  step: '1',
                  title: 'LOCAL ENCRYPTION',
                  description: 'Your trade data (YES/NO, amount) is encrypted on your device using SEAL before being sent to the blockchain.',
                },
                {
                  step: '2',
                  title: 'ON-CHAIN STORAGE',
                  description: 'The encrypted trade is stored directly on the Sui blockchain as part of your transaction.',
                },
                {
                  step: '3',
                  title: 'ON-CHAIN DECRYPTION',
                  description: 'The smart contract decrypts your trade using threshold cryptography (BLS12-381) and executes it via the LMSR pricing formula.',
                },
                {
                  step: '4',
                  title: 'PRIVACY PRESERVED',
                  description: 'Only the market probability change is visible on-chain. Your individual trade details remain encrypted forever.',
                },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-4 p-4 border-4 border-foreground">
                  <div className="w-8 h-8 border-4 border-foreground flex items-center justify-center brutalist-mono font-bold">
                    {item.step}
                  </div>
                  <div className="flex-1">
                    <h4 className="brutalist-title text-lg mb-1">{item.title}</h4>
                    <p className="brutalist-mono text-xs uppercase">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
    </>
  );
}
