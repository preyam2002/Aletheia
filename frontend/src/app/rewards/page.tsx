"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/useToast";
import { motion } from "framer-motion";
import {
  Gift,
  TrendingUp,
  Users,
  Target,
  Sparkles,
  Trophy,
  Clock,
  CheckCircle2,
  Wallet,
  DollarSign,
  Calculator,
} from "lucide-react";
import { RewardsCalculator } from "@/components/RewardsCalculator";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface Reward {
  rewardId: string;
  rewardType: string;
  amount: number;
  status: string;
  earnedAt: number;
  claimedAt?: number;
  metadata?: any;
}

interface RewardSummary {
  totalEarned: number;
  totalClaimable: number;
  totalClaimed: number;
}

export default function RewardsPage() {
  const account = useCurrentAccount();
  const { showToast } = useToast();

  const [rewards, setRewards] = useState<Reward[]>([]);
  const [summary, setSummary] = useState<RewardSummary>({
    totalEarned: 0,
    totalClaimable: 0,
    totalClaimed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [activeTab, setActiveTab] = useState("all");

  useEffect(() => {
    if (account) {
      loadRewards();
    } else {
      setRewards([]);
      setLoading(false);
    }
  }, [account]);

  const loadRewards = async () => {
    if (!account) return;

    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/rewards/user/${account.address}`);
      if (res.ok) {
        const data = await res.json();
        setRewards(data.rewards);
        setSummary(data.summary);
      }
    } catch (error) {
      console.error("Error loading rewards:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAll = async () => {
    if (!account) return;

    const claimableRewards = rewards.filter((r) => r.status === "claimable");
    if (claimableRewards.length === 0) {
      showToast("No rewards to claim", "error");
      return;
    }

    setClaiming(true);

    try {
      const res = await fetch(`${API_URL}/api/rewards/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userAddress: account.address,
          rewardIds: claimableRewards.map((r) => r.rewardId),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        showToast(
          `Claimed ${data.claimedRewards} rewards (${formatSUI(data.totalAmount)} SUI)`,
          "success"
        );
        loadRewards();
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to claim rewards", "error");
      }
    } catch (error) {
      console.error("Error claiming rewards:", error);
      showToast("Failed to claim rewards", "error");
    } finally {
      setClaiming(false);
    }
  };

  const formatSUI = (amount: number) => {
    return (amount / 1_000_000_000).toFixed(4);
  };

  const getRewardTypeIcon = (type: string) => {
    switch (type) {
      case "liquidity_mining":
        return <TrendingUp className="h-5 w-5 text-blue-500" />;
      case "trading_volume":
        return <DollarSign className="h-5 w-5 text-green-500" />;
      case "market_creation":
        return <Target className="h-5 w-5 text-purple-500" />;
      case "referral":
        return <Users className="h-5 w-5 text-orange-500" />;
      case "early_adopter":
        return <Trophy className="h-5 w-5 text-yellow-500" />;
      default:
        return <Gift className="h-5 w-5 text-primary" />;
    }
  };

  const getRewardTypeLabel = (type: string) => {
    return type
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const filteredRewards = rewards.filter((r) => {
    if (activeTab === "all") return true;
    if (activeTab === "claimable") return r.status === "claimable";
    if (activeTab === "claimed") return r.status === "claimed";
    return true;
  });

  if (!account) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-6xl mx-auto">
          <Alert>
            <Wallet className="h-4 w-4" />
            <AlertDescription>
              Please connect your wallet to view your rewards.
            </AlertDescription>
          </Alert>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Gift className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">Rewards</h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Earn rewards for providing liquidity, trading, and creating markets
          </p>
        </motion.div>

        {/* Summary Cards */}
        <div className="grid gap-4 md:grid-cols-3 mb-6">
          <Card className="glassmorphic">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Earned
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <div className="text-3xl font-bold font-data text-primary">
                    {formatSUI(summary.totalEarned)} SUI
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    All-time rewards earned
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Claimable
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <div className="text-3xl font-bold font-data text-green-500">
                    {formatSUI(summary.totalClaimable)} SUI
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Ready to claim now
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Already Claimed
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <div className="text-3xl font-bold font-data">
                    {formatSUI(summary.totalClaimed)} SUI
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Successfully claimed
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Claim Button */}
        {summary.totalClaimable > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6"
          >
            <Button
              size="lg"
              className="w-full md:w-auto gap-2"
              onClick={handleClaimAll}
              disabled={claiming}
            >
              {claiming ? (
                <>
                  <Spinner size="sm" />
                  Claiming...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  Claim All Rewards ({formatSUI(summary.totalClaimable)} SUI)
                </>
              )}
            </Button>
          </motion.div>
        )}

        {/* Rewards Calculator */}
        <div className="mb-6">
          <RewardsCalculator currentBalance={summary.totalEarned} />
        </div>

        {/* Rewards List */}
        <Card className="glassmorphic">
          <CardHeader>
            <CardTitle>Reward History</CardTitle>
            <CardDescription>
              View all your rewards earned on the platform
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="mb-4">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="claimable">Claimable</TabsTrigger>
                <TabsTrigger value="claimed">Claimed</TabsTrigger>
              </TabsList>

              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Spinner size="lg" />
                </div>
              ) : filteredRewards.length === 0 ? (
                <div className="text-center py-12">
                  <Gift className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">No rewards found</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredRewards.map((reward, index) => (
                    <motion.div
                      key={reward.rewardId}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="p-4 bg-muted/30 rounded-lg border border-border flex items-center justify-between"
                    >
                      <div className="flex items-center gap-4">
                        {getRewardTypeIcon(reward.rewardType)}
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold">
                              {getRewardTypeLabel(reward.rewardType)}
                            </p>
                            <Badge
                              variant={
                                reward.status === "claimable" ? "default" : "outline"
                              }
                            >
                              {reward.status === "claimable" ? (
                                <Clock className="h-3 w-3 mr-1" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                              )}
                              {reward.status}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            Earned: {new Date(reward.earnedAt).toLocaleDateString()}
                            {reward.claimedAt &&
                              ` • Claimed: ${new Date(reward.claimedAt).toLocaleDateString()}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold font-data text-primary">
                          +{formatSUI(reward.amount)} SUI
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </Tabs>
          </CardContent>
        </Card>

        {/* Info Section */}
        <Alert className="mt-6">
          <Sparkles className="h-4 w-4" />
          <AlertDescription className="text-xs">
            <strong>How to earn rewards:</strong> Provide liquidity by trading on markets,
            create new prediction markets, refer friends to the platform, and participate
            in early adopter programs. Rewards are calculated periodically and become
            claimable automatically.
          </AlertDescription>
        </Alert>
      </div>
    </main>
  );
}
