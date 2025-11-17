"use client";

import { motion } from "framer-motion";
import { WalletButton } from "@/components/WalletButton";
import { Logo } from "@/components/Logo";
import { CreateMarketForm } from "@/components/CreateMarketForm";
import { LMSRMarketList } from "@/components/LMSRMarketList";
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
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      {/* Navigation - Link back to landing */}
      <nav className="max-w-7xl mx-auto mb-8">
        <Link href="/landing">
          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Landing
          </Button>
        </Link>
      </nav>

      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex justify-between items-center mb-8">
            <div>
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <Logo size="lg" animated={true} showText={true} />
                <p className="text-xl text-muted-foreground mt-2">
                  Prediction Market for Truth
                </p>
              </motion.div>
            </div>
            <WalletButton />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="grid gap-6 md:grid-cols-3 mb-8"
          >
            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Create Markets</CardTitle>
                <CardDescription>
                  Create prediction markets for any claim with verifiable
                  evidence
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Stake & Trade</CardTitle>
                <CardDescription>
                  Stake SUI on YES/NO positions with dynamic odds
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>AI Verification</CardTitle>
                <CardDescription>
                  AI oracle verifies claims and resolves markets
                </CardDescription>
              </CardHeader>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="text-center"
          >
            <Button
              onClick={() => setShowCreateForm(!showCreateForm)}
              size="lg"
            >
              {showCreateForm ? "Hide Form" : "Create New Market"}
            </Button>
          </motion.div>
        </header>

        {showCreateForm && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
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
          transition={{ duration: 0.5, delay: 0.6 }}
        >
          <LMSRMarketList />
        </motion.div>
      </div>
    </main>
  );
}
