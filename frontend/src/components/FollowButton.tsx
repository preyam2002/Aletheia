"use client";

import { useState, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { Button } from '@/components/ui/button';
import { UserPlus, UserMinus, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface FollowButtonProps {
  targetAddress: string;
  onFollowChange?: (isFollowing: boolean) => void;
}

export function FollowButton({ targetAddress, onFollowChange }: FollowButtonProps) {
  const account = useCurrentAccount();
  const { toast } = useToast();
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    checkFollowStatus();
  }, [account?.address, targetAddress]);

  const checkFollowStatus = async () => {
    if (!account?.address) {
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(
        `${API_URL}/api/social/is-following?follower=${account.address}&following=${targetAddress}`
      );
      if (res.ok) {
        const data = await res.json();
        setIsFollowing(data.isFollowing);
      }
    } catch (error) {
      console.error('Error checking follow status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!account?.address) {
      toast({
        title: 'Connect Wallet',
        description: 'Please connect your wallet to follow traders',
        variant: 'destructive',
      });
      return;
    }

    if (account.address === targetAddress) {
      toast({
        title: 'Invalid Action',
        description: 'You cannot follow yourself',
        variant: 'destructive',
      });
      return;
    }

    setProcessing(true);

    try {
      const endpoint = isFollowing ? '/api/social/unfollow' : '/api/social/follow';
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          follower: account.address,
          following: targetAddress,
        }),
      });

      if (res.ok) {
        const newFollowState = !isFollowing;
        setIsFollowing(newFollowState);
        onFollowChange?.(newFollowState);

        toast({
          title: newFollowState ? 'Following!' : 'Unfollowed',
          description: newFollowState
            ? 'You are now following this trader'
            : 'You have unfollowed this trader',
        });
      } else {
        const error = await res.json();
        toast({
          title: 'Error',
          description: error.error || 'Failed to update follow status',
          variant: 'destructive',
        });
      }
    } catch (error) {
      console.error('Error toggling follow:', error);
      toast({
        title: 'Error',
        description: 'Failed to update follow status',
        variant: 'destructive',
      });
    } finally {
      setProcessing(false);
    }
  };

  if (!account?.address || account.address === targetAddress) {
    return null;
  }

  if (loading) {
    return (
      <Button size="sm" variant="outline" disabled>
        <Loader2 className="h-4 w-4 animate-spin" />
      </Button>
    );
  }

  return (
    <Button
      size="sm"
      variant={isFollowing ? 'outline' : 'default'}
      onClick={handleToggleFollow}
      disabled={processing}
      className="min-w-[100px]"
    >
      {processing ? (
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
      ) : isFollowing ? (
        <UserMinus className="h-4 w-4 mr-2" />
      ) : (
        <UserPlus className="h-4 w-4 mr-2" />
      )}
      {isFollowing ? 'Unfollow' : 'Follow'}
    </Button>
  );
}
