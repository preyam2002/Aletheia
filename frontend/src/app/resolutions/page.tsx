"use client";

import { useState, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Scale,
  CheckCircle,
  XCircle,
  AlertCircle,
  TrendingUp,
  Users,
  RefreshCw,
  ExternalLink,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface Resolution {
  _id: string;
  marketId: string;
  proposedBy: string;
  proposedOutcome: boolean;
  evidence: {
    title: string;
    description: string;
    sourceUrls: string[];
  };
  votes: {
    yes: number;
    no: number;
    voters: Array<{
      address: string;
      vote: 'yes' | 'no';
      weight: number;
      timestamp: Date;
    }>;
  };
  status: 'pending' | 'approved' | 'rejected' | 'disputed';
  createdAt: string;
  updatedAt: string;
}

interface Market {
  marketId: string;
  statement: string;
}

export default function ResolutionsPage() {
  const account = useCurrentAccount();
  const { toast } = useToast();

  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [markets, setMarkets] = useState<Map<string, Market>>(new Map());
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');

  useEffect(() => {
    loadResolutions();
  }, [filter]);

  const loadResolutions = async () => {
    try {
      setLoading(true);
      const statusParam = filter === 'all' ? '' : `?status=${filter}`;
      const res = await fetch(`${API_URL}/api/resolutions${statusParam}`);

      if (res.ok) {
        const data = await res.json();
        setResolutions(data);

        // Load market details
        const marketIds = [...new Set(data.map((r: Resolution) => r.marketId))];
        const marketPromises = marketIds.map(id =>
          fetch(`${API_URL}/api/markets/${id}`).then(r => r.json())
        );
        const marketData = await Promise.all(marketPromises);
        const marketMap = new Map(marketData.map(m => [m.marketId, m]));
        setMarkets(marketMap);
      }
    } catch (error) {
      console.error('Error loading resolutions:', error);
      toast({
        title: 'Error',
        description: 'Failed to load resolutions',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (resolutionId: string, vote: 'yes' | 'no') => {
    if (!account?.address) {
      toast({
        title: 'Wallet Required',
        description: 'Please connect your wallet to vote',
        variant: 'destructive',
      });
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/resolutions/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolutionId,
          voterAddress: account.address,
          vote,
        }),
      });

      if (res.ok) {
        toast({
          title: 'Vote Recorded',
          description: `You voted ${vote.toUpperCase()} on this resolution`,
        });
        loadResolutions();
      } else {
        const error = await res.json();
        toast({
          title: 'Vote Failed',
          description: error.message || 'Failed to record vote',
          variant: 'destructive',
        });
      }
    } catch (error) {
      console.error('Error voting:', error);
      toast({
        title: 'Error',
        description: 'Failed to submit vote',
        variant: 'destructive',
      });
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'rejected':
        return <XCircle className="h-5 w-5 text-red-500" />;
      case 'disputed':
        return <AlertCircle className="h-5 w-5 text-yellow-500" />;
      default:
        return <Scale className="h-5 w-5 text-blue-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'border-green-500/20 bg-green-500/5';
      case 'rejected':
        return 'border-red-500/20 bg-red-500/5';
      case 'disputed':
        return 'border-yellow-500/20 bg-yellow-500/5';
      default:
        return 'border-blue-500/20 bg-blue-500/5';
    }
  };

  const hasUserVoted = (resolution: Resolution) => {
    if (!account?.address) return false;
    return resolution.votes.voters.some(v => v.address === account.address);
  };

  const getUserVote = (resolution: Resolution) => {
    if (!account?.address) return null;
    const voter = resolution.votes.voters.find(v => v.address === account.address);
    return voter?.vote || null;
  };

  const calculateVotePercentage = (resolution: Resolution) => {
    const total = resolution.votes.yes + resolution.votes.no;
    if (total === 0) return { yesPercent: 0, noPercent: 0 };
    return {
      yesPercent: (resolution.votes.yes / total) * 100,
      noPercent: (resolution.votes.no / total) * 100,
    };
  };

  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold gradient-text-animated mb-2">
              Market Resolutions
            </h1>
            <p className="text-muted-foreground">
              Community-driven governance for market outcomes
            </p>
          </div>
          <Button
            onClick={loadResolutions}
            variant="outline"
            size="icon"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-2 flex-wrap">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
            <Button
              key={f}
              onClick={() => setFilter(f)}
              variant={filter === f ? 'default' : 'outline'}
              size="sm"
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Button>
          ))}
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="glassmorphic">
            <CardContent className="pt-6 text-center">
              <Scale className="h-8 w-8 text-blue-500 mx-auto mb-2" />
              <p className="text-3xl font-bold">
                {resolutions.filter(r => r.status === 'pending').length}
              </p>
              <p className="text-sm text-muted-foreground">Pending</p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="pt-6 text-center">
              <CheckCircle className="h-8 w-8 text-green-500 mx-auto mb-2" />
              <p className="text-3xl font-bold">
                {resolutions.filter(r => r.status === 'approved').length}
              </p>
              <p className="text-sm text-muted-foreground">Approved</p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="pt-6 text-center">
              <Users className="h-8 w-8 text-purple-500 mx-auto mb-2" />
              <p className="text-3xl font-bold">
                {resolutions.reduce((sum, r) => sum + r.votes.voters.length, 0)}
              </p>
              <p className="text-sm text-muted-foreground">Total Votes</p>
            </CardContent>
          </Card>
        </div>

        {/* Resolutions List */}
        {loading ? (
          <div className="text-center py-12 text-muted-foreground">
            Loading resolutions...
          </div>
        ) : resolutions.length === 0 ? (
          <Card className="glassmorphic">
            <CardContent className="py-12 text-center">
              <Scale className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Resolutions Found</h3>
              <p className="text-sm text-muted-foreground">
                {filter === 'pending'
                  ? 'No pending resolutions at this time'
                  : `No ${filter} resolutions found`}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {resolutions.map((resolution, idx) => {
              const market = markets.get(resolution.marketId);
              const { yesPercent, noPercent } = calculateVotePercentage(resolution);
              const userVote = getUserVote(resolution);
              const hasVoted = hasUserVoted(resolution);

              return (
                <motion.div
                  key={resolution._id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                >
                  <Card className={`glassmorphic ${getStatusColor(resolution.status)}`}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            {getStatusIcon(resolution.status)}
                            <Badge variant={resolution.status === 'pending' ? 'default' : 'secondary'}>
                              {resolution.status}
                            </Badge>
                            <Badge variant="outline">
                              {resolution.proposedOutcome ? 'Resolve YES' : 'Resolve NO'}
                            </Badge>
                          </div>
                          <CardTitle className="text-xl mb-2">
                            {resolution.evidence.title}
                          </CardTitle>
                          {market && (
                            <Link
                              href={`/graph/${resolution.marketId}`}
                              className="text-sm text-muted-foreground hover:text-primary flex items-center gap-1"
                            >
                              <TrendingUp className="h-3 w-3" />
                              {market.statement}
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      {/* Evidence */}
                      <div>
                        <h4 className="font-semibold mb-2">Evidence</h4>
                        <p className="text-sm text-muted-foreground mb-2">
                          {resolution.evidence.description}
                        </p>
                        {resolution.evidence.sourceUrls.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {resolution.evidence.sourceUrls.map((url, i) => (
                              <a
                                key={i}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-blue-500 hover:underline flex items-center gap-1"
                              >
                                Source {i + 1}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Vote Progress */}
                      <div>
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-green-500 flex items-center gap-1">
                            <ThumbsUp className="h-3 w-3" />
                            YES {yesPercent.toFixed(1)}%
                          </span>
                          <span className="text-red-500 flex items-center gap-1">
                            <ThumbsDown className="h-3 w-3" />
                            NO {noPercent.toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                          <div className="h-full flex">
                            <div
                              className="bg-green-500"
                              style={{ width: `${yesPercent}%` }}
                            />
                            <div
                              className="bg-red-500"
                              style={{ width: `${noPercent}%` }}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {resolution.votes.voters.length} vote{resolution.votes.voters.length !== 1 ? 's' : ''} cast
                        </p>
                      </div>

                      {/* Voting Buttons */}
                      {resolution.status === 'pending' && (
                        <div className="flex gap-2">
                          <Button
                            onClick={() => handleVote(resolution._id, 'yes')}
                            disabled={hasVoted}
                            variant={userVote === 'yes' ? 'default' : 'outline'}
                            className={`flex-1 ${userVote === 'yes' ? 'bg-green-600 hover:bg-green-700' : ''}`}
                          >
                            <ThumbsUp className="h-4 w-4 mr-2" />
                            {userVote === 'yes' ? 'Voted YES' : 'Vote YES'}
                          </Button>
                          <Button
                            onClick={() => handleVote(resolution._id, 'no')}
                            disabled={hasVoted}
                            variant={userVote === 'no' ? 'default' : 'outline'}
                            className={`flex-1 ${userVote === 'no' ? 'bg-red-600 hover:bg-red-700' : ''}`}
                          >
                            <ThumbsDown className="h-4 w-4 mr-2" />
                            {userVote === 'no' ? 'Voted NO' : 'Vote NO'}
                          </Button>
                        </div>
                      )}

                      {/* Metadata */}
                      <div className="text-xs text-muted-foreground flex items-center justify-between">
                        <span>
                          Proposed by {resolution.proposedBy.slice(0, 6)}...{resolution.proposedBy.slice(-4)}
                        </span>
                        <span>
                          {new Date(resolution.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
