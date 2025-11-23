"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ThumbsUp, ThumbsDown, Clock, Users, CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/useToast";

interface Vote {
  oracleId: string;
  oracleName: string;
  vote: 'approve' | 'reject' | 'abstain';
  confidence: number;
  reasoning: string;
  submittedAt: string;
}

interface EarlyResolution {
  _id: string;
  marketId: string;
  requester: string;
  status: 'pending' | 'voting' | 'approved' | 'rejected' | 'refunded';
  votingDeadline?: string;
  requiredVotes: number;
  requiredConsensus: number;
  approveVotes: number;
  rejectVotes: number;
  abstainVotes: number;
  createdAt: string;
}

interface EarlyResolutionVotingPanelProps {
  marketId: string;
}

export function EarlyResolutionVotingPanel({ marketId }: EarlyResolutionVotingPanelProps) {
  const { showToast } = useToast();
  const [earlyResolution, setEarlyResolution] = useState<EarlyResolution | null>(null);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [marketResolveTime, setMarketResolveTime] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEarlyResolution();
    fetchMarketDetails();
  }, [marketId]);

  const fetchMarketDetails = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/markets/${marketId}`);
      if (response.ok) {
        const data = await response.json();
        setMarketResolveTime(data.resolveTime);
      }
    } catch (error) {
      console.error("Error fetching market details:", error);
    }
  };

  const fetchEarlyResolution = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/markets/${marketId}/early-resolution`
      );

      if (!response.ok) {
        setEarlyResolution(null);
        setVotes([]);
        return;
      }

      const data = await response.json();
      const requests = data.requests || [];

      // Get the latest voting or approved/rejected request
      const activeRequest = requests.find((r: EarlyResolution) =>
        ['voting', 'approved', 'rejected'].includes(r.status)
      );

      if (activeRequest) {
        setEarlyResolution(activeRequest);

        // Fetch votes
        const votesResponse = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/early-resolutions/${activeRequest._id}/votes`
        );

        if (votesResponse.ok) {
          const votesData = await votesResponse.json();
          setVotes(votesData.votes || []);
        }
      } else {
        setEarlyResolution(null);
        setVotes([]);
      }
    } catch (error) {
      console.error("Error fetching early resolution:", error);
      showToast("Failed to fetch early resolution data", "error");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Early Resolution Voting</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Loading...</p>
        </CardContent>
      </Card>
    );
  }

  if (!earlyResolution) {
    return null;
  }

  const totalVotes = earlyResolution.approveVotes + earlyResolution.rejectVotes + earlyResolution.abstainVotes;
  const decidingVotes = earlyResolution.approveVotes + earlyResolution.rejectVotes;
  const approvalPercentage = decidingVotes > 0
    ? (earlyResolution.approveVotes / decidingVotes) * 100
    : 0;

  const timeRemaining = earlyResolution.votingDeadline
    ? Math.max(0, new Date(earlyResolution.votingDeadline).getTime() - Date.now())
    : 0;
  const hoursRemaining = Math.floor(timeRemaining / (1000 * 60 * 60));
  const minutesRemaining = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));

  const getStatusBadge = () => {
    switch (earlyResolution.status) {
      case 'voting':
        return <Badge variant="outline" className="gap-1"><Clock className="h-3 w-3" /> Voting</Badge>;
      case 'approved':
        return <Badge className="gap-1 bg-chart-2"><CheckCircle2 className="h-3 w-3" /> Approved</Badge>;
      case 'rejected':
        return <Badge variant="destructive" className="gap-1"><XCircle className="h-3 w-3" /> Rejected</Badge>;
      default:
        return null;
    }
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Early Resolution Request</CardTitle>
            <CardDescription>
              Multi-oracle voting in progress
            </CardDescription>
          </div>
          {getStatusBadge()}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Voting Progress */}
        <div>
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-muted-foreground">Votes Collected</span>
            <span className="font-medium">
              {totalVotes} / {earlyResolution.requiredVotes}
            </span>
          </div>
          <Progress
            value={(totalVotes / earlyResolution.requiredVotes) * 100}
            className="h-2"
          />
        </div>

        {/* Approval Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="text-center">
            <div className="flex items-center justify-center gap-1 text-chart-2 mb-1">
              <ThumbsUp className="h-4 w-4" />
              <span className="text-lg font-bold">{earlyResolution.approveVotes}</span>
            </div>
            <p className="text-xs text-muted-foreground">Approve</p>
          </div>
          <div className="text-center">
            <div className="flex items-center justify-center gap-1 text-destructive mb-1">
              <ThumbsDown className="h-4 w-4" />
              <span className="text-lg font-bold">{earlyResolution.rejectVotes}</span>
            </div>
            <p className="text-xs text-muted-foreground">Reject</p>
          </div>
          <div className="text-center">
            <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
              <Users className="h-4 w-4" />
              <span className="text-lg font-bold">{earlyResolution.abstainVotes}</span>
            </div>
            <p className="text-xs text-muted-foreground">Abstain</p>
          </div>
        </div>

        {/* Consensus */}
        {decidingVotes > 0 && (
          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground">Consensus</span>
              <span className="font-medium">
                {approvalPercentage.toFixed(1)}% (need {earlyResolution.requiredConsensus}%)
              </span>
            </div>
            <Progress
              value={approvalPercentage}
              className="h-2"
            />
          </div>
        )}

        {/* Time Remaining */}
        {earlyResolution.status === 'voting' && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            {timeRemaining > 0 ? (
              <span>
                {hoursRemaining}h {minutesRemaining}m remaining
              </span>
            ) : (
              <span>
                {marketResolveTime ? (
                  (() => {
                    const resolutionTimeRemaining = Math.max(0, marketResolveTime - Date.now());
                    const resMinutes = Math.floor(resolutionTimeRemaining / (1000 * 60));
                    return resolutionTimeRemaining > 0 
                      ? `Resolution in ${resMinutes} mins`
                      : "Resolution pending...";
                  })()
                ) : (
                  "Voting closed"
                )}
              </span>
            )}
          </div>
        )}

        <Separator />

        {/* Oracle Votes */}
        <div>
          <h4 className="text-sm font-semibold mb-3">Oracle Votes ({votes.length})</h4>
          <div className="space-y-2">
            {votes.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No votes submitted yet
              </p>
            ) : (
              votes.map((vote, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                >
                  <div className="flex-1">
                    <p className="text-sm font-medium">{vote.oracleName}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {vote.reasoning}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {vote.vote === 'approve' && (
                      <Badge variant="outline" className="gap-1 text-chart-2 border-chart-2">
                        <ThumbsUp className="h-3 w-3" />
                        Approve
                      </Badge>
                    )}
                    {vote.vote === 'reject' && (
                      <Badge variant="outline" className="gap-1 text-destructive border-destructive">
                        <ThumbsDown className="h-3 w-3" />
                        Reject
                      </Badge>
                    )}
                    {vote.vote === 'abstain' && (
                      <Badge variant="outline" className="gap-1">
                        Abstain
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {vote.confidence}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
