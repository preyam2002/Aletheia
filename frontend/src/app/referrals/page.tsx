"use client";

import { useState, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Gift,
  Users,
  DollarSign,
  Copy,
  Check,
  RefreshCw,
  TrendingUp,
  Trophy,
  Share2,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useToast } from '@/hooks/use-toast';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface Referral {
  _id: string;
  referee: string;
  refereeUsername?: string;
  refereeTrades: number;
  status: 'pending' | 'active' | 'claimed';
  rewards: {
    referrerEarned: number;
  };
  createdAt: string;
}

interface ReferralStats {
  totalReferrals: number;
  activeReferrals: number;
  totalEarned: number;
  referrals: Referral[];
}

export default function ReferralsPage() {
  const account = useCurrentAccount();
  const { toast } = useToast();

  const [referralCode, setReferralCode] = useState('');
  const [stats, setStats] = useState<ReferralStats>({
    totalReferrals: 0,
    activeReferrals: 0,
    totalEarned: 0,
    referrals: [],
  });
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (account?.address) {
      loadReferralCode();
      loadStats();
    }
  }, [account?.address]);

  const loadReferralCode = async () => {
    if (!account?.address) return;

    try {
      const res = await fetch(`${API_URL}/api/referrals/code/${account.address}`);

      if (res.ok) {
        const data = await res.json();
        setReferralCode(data.referralCode);
      } else if (res.status === 404) {
        // No code yet, generate one
        await generateCode();
      }
    } catch (error) {
      console.error('Error loading referral code:', error);
    }
  };

  const generateCode = async () => {
    if (!account?.address) return;

    try {
      setGenerating(true);
      const res = await fetch(`${API_URL}/api/referrals/generate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: account.address }),
      });

      if (res.ok) {
        const data = await res.json();
        setReferralCode(data.referralCode);
        toast({
          title: 'Code Generated!',
          description: 'Your unique referral code is ready to share',
        });
      }
    } catch (error) {
      console.error('Error generating code:', error);
      toast({
        title: 'Error',
        description: 'Failed to generate referral code',
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  };

  const loadStats = async () => {
    if (!account?.address) return;

    try {
      const res = await fetch(`${API_URL}/api/referrals/stats/${account.address}`);

      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast({
      title: 'Copied!',
      description: 'Referral link copied to clipboard',
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const getReferralLink = () => {
    return `${window.location.origin}/?ref=${referralCode}`;
  };

  if (!account) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="glassmorphic max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <Gift className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Connect Your Wallet</h3>
            <p className="text-sm text-muted-foreground">
              Connect your wallet to access the referral program
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold gradient-text-animated mb-2">
              Referral Program
            </h1>
            <p className="text-muted-foreground">
              Earn rewards by inviting friends to trade
            </p>
          </div>
          <Button
            onClick={() => {
              loadReferralCode();
              loadStats();
            }}
            variant="outline"
            size="icon"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        {/* Referral Code Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className="glassmorphic border-primary/20">
            <CardContent className="pt-6">
              <div className="text-center mb-6">
                <Gift className="h-12 w-12 text-primary mx-auto mb-4" />
                <h3 className="text-2xl font-bold mb-2">Your Referral Code</h3>
                <p className="text-sm text-muted-foreground">
                  Share this code and earn 5% of your referrals' first trade
                </p>
              </div>

              {referralCode ? (
                <div className="space-y-4">
                  {/* Code Display */}
                  <div className="flex items-center gap-2">
                    <Input
                      value={referralCode}
                      readOnly
                      className="text-center text-2xl font-bold font-mono"
                    />
                    <Button
                      onClick={() => copyToClipboard(referralCode)}
                      variant="outline"
                      size="icon"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-green-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>

                  {/* Link Display */}
                  <div className="flex items-center gap-2">
                    <Input
                      value={getReferralLink()}
                      readOnly
                      className="text-sm"
                    />
                    <Button
                      onClick={() => copyToClipboard(getReferralLink())}
                      variant="outline"
                      size="icon"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  onClick={generateCode}
                  disabled={generating}
                  className="w-full"
                  size="lg"
                >
                  {generating ? (
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Gift className="h-4 w-4 mr-2" />
                  )}
                  Generate Referral Code
                </Button>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="glassmorphic">
              <CardContent className="pt-6 text-center">
                <Users className="h-8 w-8 text-primary mx-auto mb-2" />
                <p className="text-3xl font-bold">{stats.totalReferrals}</p>
                <p className="text-sm text-muted-foreground">Total Referrals</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card className="glassmorphic">
              <CardContent className="pt-6 text-center">
                <TrendingUp className="h-8 w-8 text-green-500 mx-auto mb-2" />
                <p className="text-3xl font-bold">{stats.activeReferrals}</p>
                <p className="text-sm text-muted-foreground">Active Referrals</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="glassmorphic border-green-500/20">
              <CardContent className="pt-6 text-center">
                <DollarSign className="h-8 w-8 text-green-500 mx-auto mb-2" />
                <p className="text-3xl font-bold font-data text-green-500">
                  {stats.totalEarned.toFixed(2)} SUI
                </p>
                <p className="text-sm text-muted-foreground">Total Earned</p>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Referrals List */}
        <Card className="glassmorphic">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-yellow-500" />
              Your Referrals
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading referrals...
              </div>
            ) : stats.referrals.length === 0 ? (
              <div className="text-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Referrals Yet</h3>
                <p className="text-sm text-muted-foreground mb-6">
                  Share your referral code to start earning rewards
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {stats.referrals.map((ref, idx) => (
                  <motion.div
                    key={ref._id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="p-4 rounded-lg border border-border/50"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold">
                          {ref.refereeUsername || `${ref.referee.slice(0, 8)}...${ref.referee.slice(-6)}`}
                        </p>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span>{ref.refereeTrades} trades</span>
                          <span>•</span>
                          <span>{new Date(ref.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant={ref.status === 'active' ? 'default' : 'secondary'}>
                          {ref.status}
                        </Badge>
                        {ref.rewards.referrerEarned > 0 && (
                          <p className="text-sm text-green-500 font-bold mt-1">
                            +{ref.rewards.referrerEarned.toFixed(2)} SUI
                          </p>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
