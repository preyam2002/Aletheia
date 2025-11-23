'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  User,
  TrendingUp,
  Activity,
  Users,
  Calendar,
  Award,
  BarChart3,
  ArrowLeft,
  DollarSign,
  Zap,
  Target,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCurrentAccount } from '@mysten/dapp-kit';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useSuiNS } from '@/hooks/useSuiNS';
import { Logo } from '@/components/Logo';

interface TraderProfile {
  address: string;
  username?: string;
  followersCount: number;
  followingCount: number;
  totalTrades: number;
  winRate: string;
  totalVolume: string;
  avgTradeSize: string;
  mostActiveMarkets: { marketId: string; count: number }[];
  recentTradesCount: number;
  recentActivity: any[];
  joinedAt?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export default function ProfilePage() {
  const params = useParams();
  const address = params.address as string;
  const account = useCurrentAccount();
  const { toast } = useToast();
  const { formatAddress: formatAddressWithSuiNS } = useSuiNS(address);

  const [profile, setProfile] = useState<TraderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  useEffect(() => {
    if (address) {
      fetchProfile();
      checkFollowStatus();
    }
  }, [address, account?.address]);

  // Set page title dynamically based on profile
  useEffect(() => {
    if (profile) {
      const fallbackName = `${address.slice(0, 6)}...${address.slice(-4)}`;
      const displayName = profile.username || formatAddressWithSuiNS(() => fallbackName);
      document.title = `${displayName} | Aletheia`;
    } else {
      document.title = 'Trader Profile | Aletheia';
    }
  }, [profile, address, formatAddressWithSuiNS]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/social/profile/${address}`);
      const data = await response.json();
      setProfile(data);
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const checkFollowStatus = async () => {
    if (!account?.address) return;

    try {
      const response = await fetch(
        `${API_URL}/api/social/is-following?follower=${account.address}&following=${address}`
      );
      const data = await response.json();
      setIsFollowing(data.isFollowing);
    } catch (error) {
      console.error('Error checking follow status:', error);
    }
  };

  const handleFollow = async () => {
    if (!account?.address) {
      toast({
        title: 'Connect wallet',
        description: 'Please connect your wallet to follow traders',
        variant: 'destructive',
      });
      return;
    }

    if (account.address === address) {
      toast({
        title: 'Cannot follow yourself',
        description: 'You cannot follow your own account',
        variant: 'destructive',
      });
      return;
    }

    setFollowLoading(true);

    try {
      const endpoint = isFollowing ? '/api/social/unfollow' : '/api/social/follow';
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          follower: account.address,
          following: address,
        }),
      });

      if (!response.ok) throw new Error('Failed to update follow status');

      setIsFollowing(!isFollowing);
      toast({
        title: isFollowing ? 'Unfollowed' : 'Following',
        description: isFollowing
          ? `You unfollowed this trader`
          : `You are now following this trader`,
      });

      // Refresh profile to update follower count
      fetchProfile();
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to update follow status',
        variant: 'destructive',
      });
    } finally {
      setFollowLoading(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Unknown';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  };

  const formatActivity = (activity: any) => {
    const timestamp = new Date(activity.timestamp).toLocaleDateString();
    return {
      type: activity.type,
      description: JSON.stringify(activity.details).slice(0, 60),
      timestamp,
    };
  };

  if (loading) {
    return (
      <>
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <p className="text-muted-foreground mt-4">Loading profile...</p>
          </div>
      </>
    );
  }

  if (!profile) {
    return (
      <>
          <Card className="glassmorphic">
            <CardContent className="p-12 text-center">
              <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Profile Not Found</h2>
              <p className="text-muted-foreground mb-4">
                Could not find a profile for this address
              </p>
              <Link href="/traders">
                <Button>Back to Traders</Button>
              </Link>
            </CardContent>
          </Card>
      </>
    );
  }

  const fallbackName = `${address.slice(0, 6)}...${address.slice(-4)}`;
  const displayName = profile.username || formatAddressWithSuiNS(() => fallbackName);
  const isOwnProfile = account?.address === address;

  return (
    <>
        {/* Back Button and Logo */}
        <div className="flex items-center justify-between mb-4">
          <Link href="/traders">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Traders
            </Button>
          </Link>
          <Logo size="sm" animated={false} />
        </div>

        {/* Profile Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Card className="glassmorphic">
            <CardContent className="p-8">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                    <User className="h-10 w-10 text-white" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <h1 className="text-3xl font-bold">{displayName}</h1>
                      {isOwnProfile && (
                        <Badge variant="secondary">You</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground font-mono">
                      {formatAddressWithSuiNS(() => `${address.slice(0, 16)}...${address.slice(-16)}`)}
                    </p>
                    <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                      <Calendar className="h-4 w-4" />
                      <span>Joined {formatDate(profile.joinedAt)}</span>
                    </div>
                  </div>
                </div>

                {!isOwnProfile && account && (
                  <Button
                    onClick={handleFollow}
                    disabled={followLoading}
                    variant={isFollowing ? 'outline' : 'default'}
                    className="w-full md:w-auto"
                  >
                    {followLoading ? 'Loading...' : isFollowing ? 'Unfollow' : 'Follow'}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <Activity className="h-8 w-8 text-primary mx-auto mb-2" />
              <div className="text-2xl font-bold">{profile.totalTrades}</div>
              <div className="text-sm text-muted-foreground">Total Trades</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <Users className="h-8 w-8 text-blue-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{profile.followersCount}</div>
              <div className="text-sm text-muted-foreground">Followers</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <TrendingUp className="h-8 w-8 text-green-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{profile.followingCount}</div>
              <div className="text-sm text-muted-foreground">Following</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <Award className="h-8 w-8 text-yellow-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{profile.winRate}%</div>
              <div className="text-sm text-muted-foreground">Win Rate</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <DollarSign className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{parseFloat(profile.totalVolume).toFixed(0)}</div>
              <div className="text-sm text-muted-foreground">Total Volume (SUI)</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <Target className="h-8 w-8 text-orange-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{parseFloat(profile.avgTradeSize).toFixed(2)}</div>
              <div className="text-sm text-muted-foreground">Avg Trade Size</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <Zap className="h-8 w-8 text-purple-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{profile.recentTradesCount}</div>
              <div className="text-sm text-muted-foreground">Last 30 Days</div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-6 text-center">
              <BarChart3 className="h-8 w-8 text-cyan-500 mx-auto mb-2" />
              <div className="text-2xl font-bold">{profile.mostActiveMarkets.length}</div>
              <div className="text-sm text-muted-foreground">Active Markets</div>
            </CardContent>
          </Card>
        </div>

        {/* Activity Tabs */}
        <Card className="glassmorphic">
          <CardContent className="p-6">
            <Tabs defaultValue="activity" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="activity" className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" />
                  Recent Activity
                </TabsTrigger>
                <TabsTrigger value="markets" className="flex items-center gap-2">
                  <Target className="h-4 w-4" />
                  Most Active Markets
                </TabsTrigger>
              </TabsList>

              <TabsContent value="activity">
                {profile.recentActivity && profile.recentActivity.length > 0 ? (
                  <div className="space-y-4">
                    {profile.recentActivity.map((activity, index) => {
                      const formatted = formatActivity(activity);
                      return (
                        <div
                          key={index}
                          className="p-4 rounded-lg bg-accent/20 border border-border/50"
                        >
                          <div className="flex items-start justify-between">
                            <div>
                              <Badge variant="outline" className="mb-2">
                                {formatted.type}
                              </Badge>
                              <p className="text-sm text-muted-foreground">
                                {formatted.description}...
                              </p>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {formatted.timestamp}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No recent activity
                  </div>
                )}
              </TabsContent>

              <TabsContent value="markets">
                {profile.mostActiveMarkets && profile.mostActiveMarkets.length > 0 ? (
                  <div className="space-y-3">
                    {profile.mostActiveMarkets.map((market, index) => (
                      <div
                        key={market.marketId}
                        className="p-4 rounded-lg bg-accent/20 border border-border/50 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                            <span className="text-sm font-bold text-primary">#{index + 1}</span>
                          </div>
                          <div>
                            <p className="text-sm font-medium font-mono">
                              Market: {market.marketId.slice(0, 8)}...{market.marketId.slice(-6)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {market.count} {market.count === 1 ? 'trade' : 'trades'}
                            </p>
                          </div>
                        </div>
                        <Link href={`/market/${market.marketId}`}>
                          <Button variant="outline" size="sm">
                            View Market
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No trading history yet
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
    </>
  );
}
