"use client";

import { motion } from "framer-motion";
import { WalletButton } from "@/components/WalletButton";
import { Logo } from "@/components/Logo";
import { CreateMarketForm } from "@/components/CreateMarketForm";
import { MarketList } from "@/components/MarketList";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft, Sparkles, Users, Activity } from "lucide-react";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { Badge } from "@/components/ui/badge";

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface RecommendedMarket {
  marketId: string;
  tradeCount: number;
  traderCount: number;
}

export default function Home() {
  const account = useCurrentAccount();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [recommendedMarkets, setRecommendedMarkets] = useState<RecommendedMarket[]>([]);

  // Set page title
  useEffect(() => {
    document.title = 'Aletheia | Prediction Market for Truth';
  }, []);

  useEffect(() => {
    if (account?.address) {
      fetchRecommendedMarkets();
    }
  }, [account?.address]);

  const fetchRecommendedMarkets = async () => {
    if (!account?.address) return;

    try {
      const response = await fetch(
        `${API_URL}/social/recommended-markets/${account.address}?limit=6`
      );
      const data = await response.json();
      setRecommendedMarkets(data.markets || []);
    } catch (error) {
      console.error('Error fetching recommended markets:', error);
    }
  };

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8 bg-background">
      {/* Navigation - Link back to landing */}
      <nav className="max-w-7xl mx-auto mb-8 border-b-8 border-foreground pb-4">
        <Link href="/landing">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            BACK TO LANDING
          </Button>
        </Link>
      </nav>

      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-12 gap-6">
            <div>
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
              >
                <Logo size="lg" animated={false} showText={true} />
                <p className="brutalist-mono text-sm uppercase mt-2 opacity-60">
                  PREDICTION MARKET FOR TRUTH
                </p>
              </motion.div>
            </div>
            <WalletButton />
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="grid gap-0 md:grid-cols-3 mb-12 border-4 border-foreground"
          >
            <Card className="border-0 border-r-4 border-b-4 md:border-b-0 border-foreground">
              <CardHeader>
                <CardTitle>CREATE MARKETS</CardTitle>
                <CardDescription>
                  CREATE PREDICTION MARKETS FOR ANY CLAIM WITH VERIFIABLE EVIDENCE
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-0 border-r-0 md:border-r-4 border-b-4 md:border-b-0 border-foreground">
              <CardHeader>
                <CardTitle>STAKE & TRADE</CardTitle>
                <CardDescription>
                  STAKE SUI ON YES/NO POSITIONS WITH DYNAMIC ODDS
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-0">
              <CardHeader>
                <CardTitle>AI VERIFICATION</CardTitle>
                <CardDescription>
                  AI ORACLE VERIFIES CLAIMS AND RESOLVES MARKETS
                </CardDescription>
              </CardHeader>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.2 }}
            className="text-center"
          >
            <Button
              onClick={() => setShowCreateForm(!showCreateForm)}
              size="lg"
            >
              {showCreateForm ? "HIDE FORM" : "CREATE NEW MARKET"}
            </Button>
          </motion.div>
        </header>

        {showCreateForm && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mb-12"
          >
            <CreateMarketForm />
          </motion.div>
        )}

        {/* Recommended Markets Section */}
        {recommendedMarkets.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="mb-8"
          >
            <Card className="glassmorphic border-primary/20">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" />
                    <CardTitle>Recommended For You</CardTitle>
                    <Badge variant="secondary" className="ml-2">
                      {recommendedMarkets.length} markets
                    </Badge>
                  </div>
                  <Link href="/feed">
                    <Button variant="ghost" size="sm">
                      View All →
                    </Button>
                  </Link>
                </div>
                <CardDescription>
                  Markets where traders you follow are actively trading
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {recommendedMarkets.map((market) => (
                    <Link key={market.marketId} href={`/market/${market.marketId}`}>
                      <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer h-full">
                        <CardContent className="p-4">
                          <div className="space-y-3">
                            <div className="flex items-start justify-between">
                              <Badge variant="outline" className="text-xs">
                                Hot
                              </Badge>
                              <div className="flex gap-2 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Users className="h-3 w-3" />
                                  {market.traderCount}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Activity className="h-3 w-3" />
                                  {market.tradeCount}
                                </span>
                              </div>
                            </div>
                            <p className="text-sm font-medium font-mono truncate">
                              {market.marketId.slice(0, 12)}...{market.marketId.slice(-8)}
                            </p>
                            <div className="text-xs text-muted-foreground">
                              {market.traderCount} {market.traderCount === 1 ? 'trader' : 'traders'} you follow
                              {market.tradeCount > 1 && ` · ${market.tradeCount} recent trades`}
                            </div>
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

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.3 }}
        >
          <MarketList />
        </motion.div>
      </div>
    </main>
  );
}
