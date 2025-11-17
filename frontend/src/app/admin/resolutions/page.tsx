"use client";

import { useState, useEffect } from "react";
import { AdminNav } from "@/components/AdminNav";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Vote,
  TrendingUp,
  TrendingDown,
  Info,
  Send,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { useCurrentAccount } from "@mysten/dapp-kit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface OracleOpinion {
  oracleId: string;
  oracleAddress: string;
  oracleName: string;
  vote: boolean | null;
  confidence: number;
  reasoning: string;
  evidence?: string;
  submittedAt: string;
  responseTime: number;
}

interface PendingResolution {
  resolutionId: string;
  marketId: string;
  marketStatement: string;
  requestedAt: string;
  votingDeadline: string;
  currentVotes: number;
  requiredVotes: number;
  requiredConsensus: number;
  opinions?: OracleOpinion[];
  metadata?: {
    category: string;
    closeTime: string;
    totalVolume: number;
    participantCount: number;
  };
}

interface ResolutionDetail extends PendingResolution {
  status: string;
  finalResolution?: {
    outcome: boolean;
    consensusReached: boolean;
    votesYes: number;
    votesNo: number;
    votesUndecided: number;
    consensusPercentage: number;
    resolvedAt: string;
  };
}

export default function OracleResolutionPage() {
  const account = useCurrentAccount();
  const { showToast } = useToast();

  const [pendingResolutions, setPendingResolutions] = useState<PendingResolution[]>([]);
  const [selectedResolution, setSelectedResolution] = useState<ResolutionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Opinion form state
  const [vote, setVote] = useState<boolean | null>(null);
  const [confidence, setConfidence] = useState(75);
  const [reasoning, setReasoning] = useState("");
  const [evidence, setEvidence] = useState("");

  useEffect(() => {
    if (account?.address) {
      loadPendingResolutions();
      const interval = setInterval(loadPendingResolutions, 30000); // Refresh every 30s
      return () => clearInterval(interval);
    } else {
      setLoading(false);
    }
  }, [account?.address]);

  const loadPendingResolutions = async () => {
    if (!account?.address) return;

    try {
      setLoading(true);
      const res = await fetch(
        `${API_URL}/api/oracle-resolutions/pending/${account.address}`
      );
      if (res.ok) {
        const data = await res.json();
        setPendingResolutions(data.resolutions);
      }
    } catch (error) {
      console.error("Error loading pending resolutions:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadResolutionDetail = async (resolutionId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/oracle-resolutions/${resolutionId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedResolution(data.resolution);
      }
    } catch (error) {
      console.error("Error loading resolution detail:", error);
      showToast("Failed to load resolution details", "error");
    }
  };

  const handleSubmitOpinion = async () => {
    if (!account?.address || !selectedResolution) return;

    if (vote === null) {
      showToast("Please select a vote option", "error");
      return;
    }

    if (!reasoning.trim()) {
      showToast("Please provide reasoning for your vote", "error");
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch(
        `${API_URL}/api/oracle-resolutions/${selectedResolution.resolutionId}/submit-opinion`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            oracleAddress: account.address,
            vote,
            confidence,
            reasoning,
            evidence: evidence || undefined,
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        showToast("Opinion submitted successfully!", "success");

        // Reset form
        setVote(null);
        setConfidence(75);
        setReasoning("");
        setEvidence("");
        setSelectedResolution(null);

        // Reload pending resolutions
        loadPendingResolutions();
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to submit opinion", "error");
      }
    } catch (error) {
      showToast("Failed to submit opinion", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimeRemaining = (deadline: string) => {
    const now = new Date();
    const end = new Date(deadline);
    const diff = end.getTime() - now.getTime();

    if (diff <= 0) return "Expired";

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    return `${hours}h ${minutes}m remaining`;
  };

  const getVoteColor = (vote: boolean | null) => {
    if (vote === true) return "text-green-500";
    if (vote === false) return "text-red-500";
    return "text-yellow-500";
  };

  if (!account) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
          <AdminNav />

          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              Please connect your wallet to view and submit oracle resolutions
            </AlertDescription>
          </Alert>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Admin Navigation */}
        <AdminNav />

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Vote className="h-8 w-8 text-primary" />
            <div>
              <h1 className="text-4xl font-bold gradient-text-animated">Oracle Resolutions</h1>
              <p className="text-muted-foreground mt-1">
                Review and vote on pending market resolutions
              </p>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Pending</p>
                    <p className="text-2xl font-bold">{pendingResolutions.length}</p>
                  </div>
                  <Clock className="h-8 w-8 text-blue-500 opacity-50" />
                </div>
              </CardContent>
            </Card>
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Urgent</p>
                    <p className="text-2xl font-bold text-red-500">
                      {
                        pendingResolutions.filter((r) => {
                          const diff = new Date(r.votingDeadline).getTime() - Date.now();
                          return diff < 6 * 60 * 60 * 1000; // Less than 6 hours
                        }).length
                      }
                    </p>
                  </div>
                  <AlertCircle className="h-8 w-8 text-red-500 opacity-50" />
                </div>
              </CardContent>
            </Card>
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Avg Required</p>
                    <p className="text-2xl font-bold">
                      {pendingResolutions.length > 0
                        ? (
                            pendingResolutions.reduce((sum, r) => sum + r.requiredVotes, 0) /
                            pendingResolutions.length
                          ).toFixed(1)
                        : 0}
                    </p>
                  </div>
                  <Vote className="h-8 w-8 text-primary opacity-50" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {loading ? (
          <Card className="glassmorphic">
            <CardContent className="py-12 flex items-center justify-center">
              <Spinner size="lg" />
            </CardContent>
          </Card>
        ) : selectedResolution ? (
          /* Resolution Detail & Voting Form */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Market Info */}
            <Card className="glassmorphic border-primary/30">
              <CardHeader>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedResolution(null)}
                  className="mb-4 w-fit"
                >
                  ← Back to list
                </Button>
                <CardTitle>Market Resolution</CardTitle>
                <CardDescription>Review the market details before voting</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="text-xs text-muted-foreground">Market Statement</Label>
                  <p className="text-lg font-semibold mt-1">{selectedResolution.marketStatement}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Category</Label>
                    <p className="font-medium">{selectedResolution.metadata?.category || "N/A"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Participants</Label>
                    <p className="font-medium">
                      {selectedResolution.metadata?.participantCount || 0}
                    </p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Total Volume</Label>
                    <p className="font-medium">
                      {(selectedResolution.metadata?.totalVolume || 0).toFixed(2)} SUI
                    </p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Time Remaining</Label>
                    <p className="font-medium text-red-500">
                      {formatTimeRemaining(selectedResolution.votingDeadline)}
                    </p>
                  </div>
                </div>

                <div>
                  <Label className="text-xs text-muted-foreground mb-2">Voting Progress</Label>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Votes Collected</span>
                      <span className="font-semibold">
                        {selectedResolution.currentVotes}/{selectedResolution.requiredVotes}
                      </span>
                    </div>
                    <Progress
                      value={(selectedResolution.currentVotes / selectedResolution.requiredVotes) * 100}
                      className="h-2"
                    />
                    <p className="text-xs text-muted-foreground">
                      {selectedResolution.requiredConsensus}% consensus required
                    </p>
                  </div>
                </div>

                {/* Existing Opinions */}
                {selectedResolution.opinions && selectedResolution.opinions.length > 0 && (
                  <div>
                    <Label className="text-xs text-muted-foreground mb-2">
                      Other Oracle Opinions
                    </Label>
                    <div className="space-y-2">
                      {selectedResolution.opinions.map((opinion, idx) => (
                        <div key={idx} className="p-3 bg-muted/30 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-semibold">{opinion.oracleName}</span>
                            <Badge
                              variant={
                                opinion.vote === true
                                  ? "default"
                                  : opinion.vote === false
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {opinion.vote === true
                                ? "YES"
                                : opinion.vote === false
                                ? "NO"
                                : "UNDECIDED"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Confidence: {opinion.confidence}%
                          </p>
                          <p className="text-sm mt-2">{opinion.reasoning}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Voting Form */}
            <Card className="glassmorphic border-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Send className="h-5 w-5 text-primary" />
                  Submit Your Opinion
                </CardTitle>
                <CardDescription>
                  Provide your vote and reasoning for this market resolution
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Vote Selection */}
                <div className="space-y-3">
                  <Label>Your Vote*</Label>
                  <div className="grid grid-cols-3 gap-3">
                    <Button
                      variant={vote === true ? "default" : "outline"}
                      onClick={() => setVote(true)}
                      className="h-20 flex-col gap-2"
                    >
                      <TrendingUp className="h-6 w-6" />
                      <span className="font-semibold">YES</span>
                    </Button>
                    <Button
                      variant={vote === false ? "destructive" : "outline"}
                      onClick={() => setVote(false)}
                      className="h-20 flex-col gap-2"
                    >
                      <TrendingDown className="h-6 w-6" />
                      <span className="font-semibold">NO</span>
                    </Button>
                    <Button
                      variant={vote === null ? "secondary" : "outline"}
                      onClick={() => setVote(null)}
                      className="h-20 flex-col gap-2"
                    >
                      <AlertCircle className="h-6 w-6" />
                      <span className="font-semibold text-xs">UNDECIDED</span>
                    </Button>
                  </div>
                </div>

                {/* Confidence Slider */}
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <Label>Confidence Level</Label>
                    <span className="text-sm font-semibold">{confidence}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={confidence}
                    onChange={(e) => setConfidence(Number(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Low</span>
                    <span>Medium</span>
                    <span>High</span>
                  </div>
                </div>

                {/* Reasoning */}
                <div className="space-y-2">
                  <Label htmlFor="reasoning">Reasoning*</Label>
                  <Textarea
                    id="reasoning"
                    value={reasoning}
                    onChange={(e) => setReasoning(e.target.value)}
                    placeholder="Explain your reasoning for this vote. Include relevant analysis, data points, or observations..."
                    rows={5}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    {reasoning.length}/500 characters
                  </p>
                </div>

                {/* Evidence */}
                <div className="space-y-2">
                  <Label htmlFor="evidence">Evidence (Optional)</Label>
                  <Textarea
                    id="evidence"
                    value={evidence}
                    onChange={(e) => setEvidence(e.target.value)}
                    placeholder="Links to sources, data, or other supporting evidence..."
                    rows={2}
                  />
                </div>

                {/* Summary */}
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    Your vote will be recorded on-chain and cannot be changed. Make sure you've
                    thoroughly reviewed the market before submitting.
                  </AlertDescription>
                </Alert>

                {/* Submit Button */}
                <Button
                  onClick={handleSubmitOpinion}
                  disabled={submitting || vote === undefined || !reasoning.trim()}
                  className="w-full gap-2"
                  size="lg"
                >
                  {submitting ? (
                    <>
                      <Spinner size="sm" />
                      Submitting Opinion...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Submit Opinion
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : pendingResolutions.length === 0 ? (
          /* No Pending Resolutions */
          <Card className="glassmorphic">
            <CardContent className="py-12 text-center">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-semibold mb-2">No Pending Resolutions</p>
              <p className="text-muted-foreground text-sm">
                You're all caught up! Check back later for new resolution requests.
              </p>
            </CardContent>
          </Card>
        ) : (
          /* Pending Resolutions List */
          <div className="grid grid-cols-1 gap-4">
            {pendingResolutions.map((resolution) => {
              const timeLeft = new Date(resolution.votingDeadline).getTime() - Date.now();
              const isUrgent = timeLeft < 6 * 60 * 60 * 1000; // Less than 6 hours

              return (
                <Card
                  key={resolution.resolutionId}
                  className={`glassmorphic ${
                    isUrgent ? "border-red-500/50" : "border-primary/20"
                  } hover:border-primary/50 transition-all cursor-pointer`}
                  onClick={() => {
                    loadResolutionDetail(resolution.resolutionId);
                  }}
                >
                  <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-start gap-3 mb-3">
                          {isUrgent && <AlertCircle className="h-5 w-5 text-red-500 mt-1" />}
                          <div className="flex-1">
                            <h3 className="font-semibold text-lg mb-2">
                              {resolution.marketStatement}
                            </h3>
                            {resolution.metadata?.category && (
                              <Badge variant="secondary" className="mb-2">
                                {resolution.metadata.category}
                              </Badge>
                            )}
                            <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {formatTimeRemaining(resolution.votingDeadline)}
                              </span>
                              <span>•</span>
                              <span>
                                {resolution.currentVotes}/{resolution.requiredVotes} votes
                              </span>
                              <span>•</span>
                              <span>{resolution.requiredConsensus}% consensus needed</span>
                            </div>
                          </div>
                        </div>

                        <Progress
                          value={(resolution.currentVotes / resolution.requiredVotes) * 100}
                          className="h-1.5"
                        />
                      </div>

                      <Button className="gap-2 whitespace-nowrap">
                        <Vote className="h-4 w-4" />
                        Vote Now
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
