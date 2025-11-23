"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { FollowButton } from '@/components/FollowButton';
import { ActivityFeed } from '@/components/ActivityFeed';
import { useSuiNS } from '@/hooks/useSuiNS';
import {
  Users,
  UserPlus,
  TrendingUp,
  Award,
  Calendar,
  ArrowLeft,
  Activity,
  Target,
} from 'lucide-react';
import { motion } from 'framer-motion';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface TraderProfile {
  address: string;
  username?: string;
  followersCount: number;
  followingCount: number;
  totalTrades: number;
  winRate: string;
  joinedAt?: string;
}

export default function TraderProfilePage() {
  const params = useParams();
  const router = useRouter();
  const address = params.address as string;
  const { formatAddress: formatAddressWithSuiNS } = useSuiNS(address);

  const [profile, setProfile] = useState<TraderProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProfile();
  }, [address]);

  const loadProfile = async () => {
    try {
      const res = await fetch(`${API_URL}/api/social/profile/${address}`);

      if (res.ok) {
        const data = await res.json();
        setProfile(data);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-muted-foreground">Loading profile...</div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Trader Not Found</h3>
            <p className="text-sm text-muted-foreground mb-6">
              This trader profile doesn&apos;t exist or hasn&apos;t made any trades yet
            </p>
            <Button onClick={() => router.back()}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const fallbackName = `${address.slice(0, 6)}...${address.slice(-4)}`;
  const displayName = profile.username || formatAddressWithSuiNS(() => fallbackName);

  return (
    <>
        {/* Back Button */}
        <Button variant="ghost" onClick={() => router.back()} className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>

        {/* Profile Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between flex-wrap gap-4">
                {/* Left: Avatar & Info */}
                <div className="flex items-center gap-4">
                  <Avatar className="h-20 w-20">
                    <AvatarFallback className="text-2xl">
                      {displayName.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  <div>
                    <h1 className="text-3xl font-bold mb-2">{displayName}</h1>
                    <p className="text-sm text-muted-foreground font-mono">
                      {formatAddressWithSuiNS(() => `${address.slice(0, 8)}...${address.slice(-8)}`)}
                    </p>
                    {profile.joinedAt && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
                        <Calendar className="h-3 w-3" />
                        Joined {new Date(profile.joinedAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Follow Button */}
                <FollowButton
                  targetAddress={address}
                  onFollowChange={() => loadProfile()}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="">
              <CardContent className="pt-6 text-center">
                <Users className="h-8 w-8 text-primary mx-auto mb-2" />
                <p className="text-3xl font-bold">{profile.followersCount}</p>
                <p className="text-sm text-muted-foreground">Followers</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card className="">
              <CardContent className="pt-6 text-center">
                <UserPlus className="h-8 w-8 text-blue-500 mx-auto mb-2" />
                <p className="text-3xl font-bold">{profile.followingCount}</p>
                <p className="text-sm text-muted-foreground">Following</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="">
              <CardContent className="pt-6 text-center">
                <TrendingUp className="h-8 w-8 text-green-500 mx-auto mb-2" />
                <p className="text-3xl font-bold">{profile.totalTrades}</p>
                <p className="text-sm text-muted-foreground">Trades</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <Card className="">
              <CardContent className="pt-6 text-center">
                <Award className="h-8 w-8 text-yellow-500 mx-auto mb-2" />
                <p className="text-3xl font-bold">{profile.winRate}%</p>
                <p className="text-sm text-muted-foreground">Win Rate</p>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Activity Feed */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <ActivityFeed address={address} limit={30} />
        </motion.div>
    </>
  );
}
