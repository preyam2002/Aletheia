"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Database,
  ShieldCheck,
  Star,
  TrendingUp,
  Filter,
  Search,
  Loader2,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/useToast";
import { useCurrentAccount } from "@mysten/dapp-kit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface VerifiedEvidence {
  id: string;
  marketId: string;
  statement: string;
  evidenceType: "text" | "media";
  verifiedBy: string;
  verificationDate: number;
  oracleConfidence: number;
  outcome: boolean;
  price: number; // SUI
  downloads: number;
  rating: number;
  category: string;
  mediaBlobId?: string;
  metadataHash?: string;
}

export default function DataMarketplace() {
  const account = useCurrentAccount();
  const [evidence, setEvidence] = useState<VerifiedEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const { showToast } = useToast();

  const fetchEvidence = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();

      if (categoryFilter !== "all") {
        params.append("category", categoryFilter);
      }
      if (searchQuery) {
        params.append("search", searchQuery);
      }
      params.append("sortBy", sortBy);

      const response = await fetch(
        `${API_URL}/api/marketplace?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch verified evidence");
      }

      const data = await response.json();
      setEvidence(data);
    } catch (error: unknown) {
      console.error("Error fetching evidence:", error);
      showToast("Failed to load verified data", "error");
      setEvidence([]);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, searchQuery, sortBy, showToast]);

  // Fetch data from backend
  useEffect(() => {
    fetchEvidence();
  }, [fetchEvidence]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery !== undefined) {
        fetchEvidence();
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery, fetchEvidence]);

  const handlePurchase = async (item: VerifiedEvidence) => {
    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    try {
      setPurchasing(item.id);

      const response = await fetch(
        `${API_URL}/api/marketplace/${item.marketId}/purchase`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            buyer: account.address,
            // transactionDigest: txDigest, // TODO: Add on-chain payment
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Purchase failed");
      }

      const data = await response.json();

      showToast("Dataset purchased successfully!", "success");

      // Download the evidence
      if (data.evidenceUrl) {
        // For now, just show success - actual download would require Walrus integration
        console.log("Evidence URL:", data.evidenceUrl);
      }

      // Refresh evidence list to update download count
      fetchEvidence();
    } catch (error: unknown) {
      console.error("Purchase error:", error);
      showToast("Failed to purchase dataset", "error");
    } finally {
      setPurchasing(null);
    }
  };

  const filteredEvidence = evidence
    .filter(
      (e) =>
        (categoryFilter === "all" || e.category === categoryFilter) &&
        (searchQuery === "" ||
          e.statement.toLowerCase().includes(searchQuery.toLowerCase()))
    )
    .sort((a, b) => {
      switch (sortBy) {
        case "recent":
          return b.verificationDate - a.verificationDate;
        case "popular":
          return b.downloads - a.downloads;
        case "rating":
          return b.rating - a.rating;
        case "confidence":
          return b.oracleConfidence - a.oracleConfidence;
        default:
          return 0;
      }
    });

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Database className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Verified Data Marketplace
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Purchase oracle-verified evidence and datasets from resolved markets
          </p>
        </motion.div>

        {/* Stats Cards */}
        <div className="grid md:grid-cols-4 gap-4 mb-8">
          <Card className="">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Total Datasets
                  </p>
                  <p className="text-2xl font-bold font-data">
                    {loading ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      evidence.length
                    )}
                  </p>
                </div>
                <ShieldCheck className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Avg Confidence
                  </p>
                  <p className="text-2xl font-bold font-data">
                    {loading ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : evidence.length > 0 ? (
                      `${(
                        (evidence.reduce(
                          (sum, e) => sum + e.oracleConfidence,
                          0
                        ) /
                          evidence.length) *
                        100
                      ).toFixed(1)}%`
                    ) : (
                      "0%"
                    )}
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-primary" />
              </div>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Total Downloads
                  </p>
                  <p className="text-2xl font-bold font-data">
                    {loading ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      evidence.reduce((sum, e) => sum + e.downloads, 0)
                    )}
                  </p>
                </div>
                <Database className="h-8 w-8 text-accent" />
              </div>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Avg Rating</p>
                  <p className="text-2xl font-bold font-data flex items-center gap-1">
                    {loading ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : evidence.length > 0 ? (
                      <>
                        {(
                          evidence.reduce((sum, e) => sum + e.rating, 0) /
                          evidence.length
                        ).toFixed(1)}
                        <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                      </>
                    ) : (
                      "0"
                    )}
                  </p>
                </div>
                <Star className="h-8 w-8 text-yellow-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="grid md:grid-cols-3 gap-4">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search verified data..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>

              {/* Category Filter */}
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger>
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="Crypto">Crypto</SelectItem>
                  <SelectItem value="Media Verification">
                    Media Verification
                  </SelectItem>
                  <SelectItem value="Politics">Politics</SelectItem>
                  <SelectItem value="Science">Science</SelectItem>
                  <SelectItem value="General">General</SelectItem>
                </SelectContent>
              </Select>

              {/* Sort */}
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger>
                  <SelectValue placeholder="Sort by..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Most Recent</SelectItem>
                  <SelectItem value="popular">Most Downloads</SelectItem>
                  <SelectItem value="rating">Highest Rated</SelectItem>
                  <SelectItem value="confidence">Highest Confidence</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Evidence Grid */}
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
          </div>
        ) : filteredEvidence.length > 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEvidence.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
              >
                <Card className="glassmorphic hover:scale-105 transition-transform cursor-pointer h-full">
                  <CardHeader>
                    <div className="flex items-start justify-between mb-2">
                      <Badge variant={item.outcome ? "default" : "destructive"}>
                        {item.outcome ? "VERIFIED TRUE" : "VERIFIED FALSE"}
                      </Badge>
                      <div className="flex items-center gap-1 text-sm">
                        <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                        <span className="font-data">{item.rating}</span>
                      </div>
                    </div>
                    <CardTitle className="text-lg line-clamp-2">
                      {item.statement}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {item.category} •{" "}
                      {new Date(item.verificationDate).toLocaleDateString()}
                    </CardDescription>
                  </CardHeader>

                  <CardContent>
                    <div className="space-y-3">
                      {/* Oracle Info */}
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">
                          Verified by:
                        </span>
                        <span className="font-medium text-xs">
                          {item.verifiedBy}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">
                          Confidence:
                        </span>
                        <Badge variant="outline" className="font-data">
                          {(item.oracleConfidence * 100).toFixed(1)}%
                        </Badge>
                      </div>

                      {item.evidenceType === "media" && item.metadataHash && (
                        <div className="text-xs text-muted-foreground">
                          <div>
                            Media Hash: {item.metadataHash.substring(0, 16)}...
                          </div>
                        </div>
                      )}

                      {/* Stats */}
                      <div className="flex items-center justify-between pt-3 border-t border-border">
                        <div className="text-sm text-muted-foreground">
                          {item.downloads} downloads
                        </div>
                        <div className="text-lg font-bold font-data text-primary">
                          {item.price.toFixed(2)} SUI
                        </div>
                      </div>

                      {/* Purchase Button */}
                      <Button
                        className="w-full"
                        variant="default"
                        onClick={() => handlePurchase(item)}
                        disabled={purchasing === item.id || !account}
                      >
                        {purchasing === item.id ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Purchasing...
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4 mr-2" />
                            {account ? "Purchase Dataset" : "Connect Wallet"}
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        ) : (
          <Card className="glassmorphic">
            <CardContent className="p-12 text-center">
              <Database className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">
                No verified data found
              </h3>
              <p className="text-muted-foreground">
                {searchQuery
                  ? "Try adjusting your search or filters"
                  : "Verified data from resolved markets will appear here"}
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
