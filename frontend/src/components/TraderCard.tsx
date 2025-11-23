'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserPlus, UserMinus, TrendingUp, Users, Activity } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useSuiNS } from '@/hooks/useSuiNS';
import Link from 'next/link';

interface Trader {
  address: string;
  username?: string;
  totalTrades: number;
  followersCount: number;
  followingCount: number;
}

interface TraderCardProps {
  trader: Trader;
  currentUserAddress?: string;
  onFollowChange?: () => void;
  showMutualConnections?: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export function TraderCard({ trader, currentUserAddress, onFollowChange, showMutualConnections }: TraderCardProps) {
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { formatAddress: formatTraderAddress } = useSuiNS(trader.address);

  useEffect(() => {
    checkFollowStatus();
  }, [trader.address, currentUserAddress]);

  const checkFollowStatus = async () => {
    if (!currentUserAddress) {
      setIsFollowing(false);
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/social/is-following?follower=${currentUserAddress}&following=${trader.address}`
      );
      const data = await response.json();
      setIsFollowing(data.isFollowing);
    } catch (error) {
      console.error('Error checking follow status:', error);
    }
  };

  const handleFollow = async () => {
    if (!currentUserAddress) {
      toast({
        title: 'Connect wallet',
        description: 'Please connect your wallet to follow traders',
        variant: 'destructive',
      });
      return;
    }

    if (currentUserAddress === trader.address) {
      toast({
        title: 'Cannot follow yourself',
        description: 'You cannot follow your own account',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);

    try {
      const endpoint = isFollowing ? '/api/social/unfollow' : '/api/social/follow';
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          follower: currentUserAddress,
          following: trader.address,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update follow status');
      }

      setIsFollowing(!isFollowing);
      toast({
        title: isFollowing ? 'Unfollowed' : 'Following',
        description: isFollowing
          ? `You unfollowed ${trader.username || formatTraderAddress(() => trader.address.slice(0, 8))}`
          : `You are now following ${trader.username || formatTraderAddress(() => trader.address.slice(0, 8))}`,
      });

      // Notify parent component
      onFollowChange?.();
    } catch (error) {
      console.error('Error updating follow status:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update follow status',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const fallbackName = `${trader.address.slice(0, 6)}...${trader.address.slice(-4)}`;
  const displayName = trader.username || formatTraderAddress(() => fallbackName);
  const isCurrentUser = currentUserAddress === trader.address;

  return (
    <Card className="glassmorphic hover:border-primary/30 transition-all">
      <CardContent className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <Link href={`/portfolio?address=${trader.address}`}>
              <h3 className="text-lg font-semibold hover:text-primary transition-colors cursor-pointer">
                {displayName}
              </h3>
            </Link>
            <p className="text-xs text-muted-foreground font-mono mt-1">
              {formatTraderAddress(() => `${trader.address.slice(0, 12)}...${trader.address.slice(-12)}`)}
            </p>
            {showMutualConnections !== undefined && showMutualConnections > 0 && (
              <Badge variant="secondary" className="mt-2 text-xs">
                {showMutualConnections} mutual {showMutualConnections === 1 ? 'connection' : 'connections'}
              </Badge>
            )}
          </div>

          {currentUserAddress && !isCurrentUser && (
            <Button
              variant={isFollowing ? 'outline' : 'default'}
              size="sm"
              onClick={handleFollow}
              disabled={loading}
              className="ml-2"
            >
              {isFollowing ? (
                <>
                  <UserMinus className="h-4 w-4 mr-1" />
                  Unfollow
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 mr-1" />
                  Follow
                </>
              )}
            </Button>
          )}

          {isCurrentUser && (
            <Badge variant="secondary" className="ml-2">
              You
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="flex flex-col items-center p-3 rounded-lg bg-accent/20">
            <Activity className="h-5 w-5 text-primary mb-1" />
            <span className="text-sm font-semibold">{trader.totalTrades}</span>
            <span className="text-xs text-muted-foreground">Trades</span>
          </div>

          <div className="flex flex-col items-center p-3 rounded-lg bg-accent/20">
            <Users className="h-5 w-5 text-chart-1 mb-1" />
            <span className="text-sm font-semibold">{trader.followersCount}</span>
            <span className="text-xs text-muted-foreground">Followers</span>
          </div>

          <div className="flex flex-col items-center p-3 rounded-lg bg-accent/20">
            <TrendingUp className="h-5 w-5 text-chart-2 mb-1" />
            <span className="text-sm font-semibold">{trader.followingCount}</span>
            <span className="text-xs text-muted-foreground">Following</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
