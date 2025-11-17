"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Database,
  ShieldCheck,
  Star,
  TrendingUp,
  Filter,
  Search,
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
  const [evidence, setEvidence] = useState<VerifiedEvidence[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");

  // Mock data - in production, fetch from backend
  useEffect(() => {
    const mockEvidence: VerifiedEvidence[] = [
      {
        id: "1",
        marketId: "market-1",
        statement: "Bitcoin reached $100k on Dec 31, 2024",
        evidenceType: "text",
        verifiedBy: "AI Oracle GPT-4",
        verificationDate: Date.now() - 86400000,
        oracleConfidence: 0.98,
        outcome: true,
        price: 0.5,
        downloads: 42,
        rating: 4.8,
        category: "Crypto",
      },
      {
        id: "2",
        marketId: "market-2",
        statement: "This image is AI-generated",
        evidenceType: "media",
        verifiedBy: "Multi-Oracle Consensus",
        verificationDate: Date.now() - 172800000,
        oracleConfidence: 0.95,
        outcome: true,
        price: 1.0,
        downloads: 28,
        rating: 4.9,
        category: "Media Verification",
        mediaBlobId: "walrus-cid-123",
        metadataHash: "0x123...abc",
      },
    ];
    setEvidence(mockEvidence);
  }, []);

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
          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Total Datasets
                  </p>
                  <p className="text-2xl font-bold font-data">
                    {evidence.length}
                  </p>
                </div>
                <ShieldCheck className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Avg Confidence
                  </p>
                  <p className="text-2xl font-bold font-data">
                    {evidence.length > 0
                      ? (
                          (evidence.reduce(
                            (sum, e) => sum + e.oracleConfidence,
                            0
                          ) /
                            evidence.length) *
                          100
                        ).toFixed(1)
                      : "0"}
                    %
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-primary" />
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Total Downloads
                  </p>
                  <p className="text-2xl font-bold font-data">
                    {evidence.reduce((sum, e) => sum + e.downloads, 0)}
                  </p>
                </div>
                <Database className="h-8 w-8 text-accent" />
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Avg Rating</p>
                  <p className="text-2xl font-bold font-data flex items-center gap-1">
                    {evidence.length > 0
                      ? (
                          evidence.reduce((sum, e) => sum + e.rating, 0) /
                          evidence.length
                        ).toFixed(1)
                      : "0"}
                    <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                  </p>
                </div>
                <Star className="h-8 w-8 text-yellow-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="glassmorphic mb-6">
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
                      <span className="font-medium">{item.verifiedBy}</span>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Confidence:</span>
                      <Badge variant="outline" className="font-data">
                        {(item.oracleConfidence * 100).toFixed(1)}%
                      </Badge>
                    </div>

                    {item.evidenceType === "media" && (
                      <div className="text-xs text-muted-foreground">
                        <div>
                          Media Hash: {item.metadataHash?.substring(0, 16)}...
                        </div>
                      </div>
                    )}

                    {/* Stats */}
                    <div className="flex items-center justify-between pt-3 border-t border-border">
                      <div className="text-sm text-muted-foreground">
                        {item.downloads} downloads
                      </div>
                      <div className="text-lg font-bold font-data text-primary">
                        {item.price} SUI
                      </div>
                    </div>

                    {/* Purchase Button */}
                    <Button className="w-full" variant="default">
                      <ShieldCheck className="h-4 w-4 mr-2" />
                      Purchase Dataset
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {filteredEvidence.length === 0 && (
          <Card className="glassmorphic">
            <CardContent className="p-12 text-center">
              <Database className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">
                No verified data found
              </h3>
              <p className="text-muted-foreground">
                Try adjusting your search or filters
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
