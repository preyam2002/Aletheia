"use client";

import { motion } from "framer-motion";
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
import { Sparkles, Users, Activity } from "lucide-react";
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
    <>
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
          <MarketList
            leftAction={
              <Button
                onClick={() => setShowCreateForm(!showCreateForm)}
                size="lg"
              >
                {showCreateForm ? "HIDE FORM" : "CREATE NEW MARKET"}
              </Button>
            }
          />
        </motion.div>
    </>
  );
}
