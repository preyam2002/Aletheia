"use client";

import { useState, useEffect } from "react";
import { AdminNav } from "@/components/AdminNav";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import {
  Shield,
  Plus,
  Edit,
  Power,
  PowerOff,
  TrendingUp,
  Award,
  Activity,
  Brain,
  User,
  Zap,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { useCurrentAccount } from "@mysten/dapp-kit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface Oracle {
  oracleId: string;
  name: string;
  type: "ai" | "admin" | "hybrid";
  address: string;
  description?: string;
  aiModel?: string;
  isActive: boolean;
  trustScore: number;
  accuracyRate: number;
  totalResolutions: number;
  correctResolutions: number;
  specializations: string[];
  permissions: {
    canResolveMarkets: boolean;
    canDecryptOrders: boolean;
    canCreateMarkets: boolean;
    canManageOracles: boolean;
  };
  metrics: {
    totalFeesEarned: number;
    totalMarketsResolved: number;
    averageConfidence: number;
    lastActiveAt?: string;
  };
}

export default function OracleManagementPage() {
  const account = useCurrentAccount();
  const { showToast } = useToast();

  const [oracles, setOracles] = useState<Oracle[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("trust");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingOracle, setEditingOracle] = useState<Oracle | null>(null);

  // New oracle form state
  const [formData, setFormData] = useState({
    name: "",
    type: "admin" as "ai" | "admin" | "hybrid",
    address: "",
    description: "",
    aiModel: "",
    apiEndpoint: "",
    specializations: "",
    stakeAmount: "0",
  });

  useEffect(() => {
    loadOracles();
  }, [filter, sortBy]);

  const loadOracles = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filter !== "all") params.append("type", filter);
      params.append("sortBy", sortBy);

      const res = await fetch(`${API_URL}/api/oracles?${params}`);
      if (res.ok) {
        const data = await res.json();
        setOracles(data.oracles);
      }
    } catch (error) {
      console.error("Error loading oracles:", error);
      showToast("Failed to load oracles", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateOracle = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    try {
      const payload = {
        ...formData,
        specializations: formData.specializations.split(",").map((s) => s.trim()),
        stakeAmount: parseFloat(formData.stakeAmount),
        adminUser:
          formData.type === "admin"
            ? {
                userId: account.address,
                role: "oracle_admin",
              }
            : undefined,
      };

      const res = await fetch(`${API_URL}/api/oracles/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        showToast("Oracle created successfully!", "success");
        setShowCreateForm(false);
        setFormData({
          name: "",
          type: "admin",
          address: "",
          description: "",
          aiModel: "",
          apiEndpoint: "",
          specializations: "",
          stakeAmount: "0",
        });
        loadOracles();
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to create oracle", "error");
      }
    } catch (error) {
      showToast("Failed to create oracle", "error");
    }
  };

  const handleToggleActive = async (oracleId: string, isActive: boolean) => {
    try {
      const endpoint = isActive ? "deactivate" : "activate";
      const res = await fetch(`${API_URL}/api/oracles/${oracleId}/${endpoint}`, {
        method: "POST",
      });

      if (res.ok) {
        showToast(`Oracle ${isActive ? "deactivated" : "activated"}`, "success");
        loadOracles();
      } else {
        showToast("Failed to toggle oracle status", "error");
      }
    } catch (error) {
      showToast("Failed to toggle oracle status", "error");
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "ai":
        return <Brain className="h-4 w-4" />;
      case "admin":
        return <User className="h-4 w-4" />;
      case "hybrid":
        return <Zap className="h-4 w-4" />;
      default:
        return <Shield className="h-4 w-4" />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "ai":
        return "border-blue-500/50 bg-blue-500/10 text-blue-500";
      case "admin":
        return "border-green-500/50 bg-green-500/10 text-green-500";
      case "hybrid":
        return "border-purple-500/50 bg-purple-500/10 text-purple-500";
      default:
        return "";
    }
  };

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Admin Navigation */}
        <AdminNav />

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Shield className="h-8 w-8 text-primary" />
              <div>
                <h1 className="text-4xl font-bold gradient-text-animated">Oracle Management</h1>
                <p className="text-muted-foreground mt-1">
                  Configure and manage AI and admin oracles
                </p>
              </div>
            </div>
            <Button onClick={() => setShowCreateForm(!showCreateForm)} className="gap-2">
              <Plus className="h-4 w-4" />
              Add Oracle
            </Button>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Oracles</p>
                    <p className="text-2xl font-bold">{oracles.length}</p>
                  </div>
                  <Shield className="h-8 w-8 text-primary opacity-50" />
                </div>
              </CardContent>
            </Card>
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Active</p>
                    <p className="text-2xl font-bold text-green-500">
                      {oracles.filter((o) => o.isActive).length}
                    </p>
                  </div>
                  <Power className="h-8 w-8 text-green-500 opacity-50" />
                </div>
              </CardContent>
            </Card>
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Avg Trust Score</p>
                    <p className="text-2xl font-bold">
                      {oracles.length > 0
                        ? (
                            oracles.reduce((sum, o) => sum + o.trustScore, 0) / oracles.length
                          ).toFixed(0)
                        : 0}
                      %
                    </p>
                  </div>
                  <Award className="h-8 w-8 text-yellow-500 opacity-50" />
                </div>
              </CardContent>
            </Card>
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Resolutions</p>
                    <p className="text-2xl font-bold">
                      {oracles.reduce((sum, o) => sum + o.totalResolutions, 0)}
                    </p>
                  </div>
                  <Activity className="h-8 w-8 text-blue-500 opacity-50" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Create Oracle Form */}
        {showCreateForm && (
          <Card className="glassmorphic border-primary/30 mb-6">
            <CardHeader>
              <CardTitle>Create New Oracle</CardTitle>
              <CardDescription>Add an AI or admin oracle to the system</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateOracle} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Oracle Name*</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g., GPT-4 Oracle"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="type">Type*</Label>
                    <Select
                      value={formData.type}
                      onValueChange={(v) =>
                        setFormData({ ...formData, type: v as "ai" | "admin" | "hybrid" })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ai">AI Oracle</SelectItem>
                        <SelectItem value="admin">Admin Oracle</SelectItem>
                        <SelectItem value="hybrid">Hybrid Oracle</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="address">SUI Address*</Label>
                    <Input
                      id="address"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="0x..."
                      required
                    />
                  </div>

                  {formData.type === "ai" && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="aiModel">AI Model</Label>
                        <Input
                          id="aiModel"
                          value={formData.aiModel}
                          onChange={(e) => setFormData({ ...formData, aiModel: e.target.value })}
                          placeholder="e.g., GPT-4, Claude, Gemini"
                        />
                      </div>

                      <div className="space-y-2 col-span-2">
                        <Label htmlFor="apiEndpoint">API Endpoint</Label>
                        <Input
                          id="apiEndpoint"
                          value={formData.apiEndpoint}
                          onChange={(e) =>
                            setFormData({ ...formData, apiEndpoint: e.target.value })
                          }
                          placeholder="https://api.example.com/resolve"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-2 col-span-2">
                    <Label htmlFor="description">Description</Label>
                    <Input
                      id="description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Brief description of the oracle"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="specializations">Specializations</Label>
                    <Input
                      id="specializations"
                      value={formData.specializations}
                      onChange={(e) =>
                        setFormData({ ...formData, specializations: e.target.value })
                      }
                      placeholder="Sports, Politics, Crypto (comma-separated)"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="stakeAmount">Stake Amount (SUI)</Label>
                    <Input
                      id="stakeAmount"
                      type="number"
                      step="0.1"
                      value={formData.stakeAmount}
                      onChange={(e) => setFormData({ ...formData, stakeAmount: e.target.value })}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button type="submit">Create Oracle</Button>
                  <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card className="glassmorphic mb-6">
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <Label className="text-xs mb-2">Filter by Type</Label>
                <Tabs value={filter} onValueChange={setFilter}>
                  <TabsList className="grid w-full grid-cols-4">
                    <TabsTrigger value="all">All</TabsTrigger>
                    <TabsTrigger value="ai">AI</TabsTrigger>
                    <TabsTrigger value="admin">Admin</TabsTrigger>
                    <TabsTrigger value="hybrid">Hybrid</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              <div className="w-full md:w-48">
                <Label className="text-xs mb-2">Sort By</Label>
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="trust">Trust Score</SelectItem>
                    <SelectItem value="accuracy">Accuracy Rate</SelectItem>
                    <SelectItem value="resolutions">Total Resolutions</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Oracle List */}
        {loading ? (
          <Card className="glassmorphic">
            <CardContent className="py-12 flex items-center justify-center">
              <Spinner size="lg" />
            </CardContent>
          </Card>
        ) : oracles.length === 0 ? (
          <Card className="glassmorphic">
            <CardContent className="py-12 text-center">
              <Shield className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
              <p className="text-muted-foreground">No oracles found</p>
              <Button onClick={() => setShowCreateForm(true)} className="mt-4" variant="outline">
                <Plus className="h-4 w-4 mr-2" />
                Add First Oracle
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {oracles.map((oracle) => (
              <Card
                key={oracle.oracleId}
                className={`glassmorphic ${!oracle.isActive ? "opacity-60" : ""}`}
              >
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="mt-1">{getTypeIcon(oracle.type)}</div>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <CardTitle className="text-lg">{oracle.name}</CardTitle>
                          <Badge variant="outline" className={getTypeColor(oracle.type)}>
                            {oracle.type.toUpperCase()}
                          </Badge>
                          {oracle.isActive ? (
                            <Badge variant="outline" className="border-green-500/50 text-green-500">
                              ● Active
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="border-gray-500/50 text-gray-500">
                              ○ Inactive
                            </Badge>
                          )}
                        </div>
                        {oracle.description && (
                          <p className="text-sm text-muted-foreground">{oracle.description}</p>
                        )}
                        <p className="text-xs text-muted-foreground mt-1">
                          {oracle.address.slice(0, 12)}...
                        </p>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">Trust Score</p>
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-bold">{oracle.trustScore}%</p>
                        <Award className="h-4 w-4 text-yellow-500" />
                      </div>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">Accuracy</p>
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-bold">{oracle.accuracyRate.toFixed(1)}%</p>
                        <TrendingUp className="h-4 w-4 text-green-500" />
                      </div>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">Resolutions</p>
                      <p className="text-lg font-bold">
                        {oracle.correctResolutions}/{oracle.totalResolutions}
                      </p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">Fees Earned</p>
                      <p className="text-lg font-bold">
                        {oracle.metrics.totalFeesEarned.toFixed(2)} SUI
                      </p>
                    </div>
                  </div>

                  {/* Specializations */}
                  {oracle.specializations.length > 0 && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-2">Specializations</p>
                      <div className="flex flex-wrap gap-2">
                        {oracle.specializations.map((spec) => (
                          <Badge key={spec} variant="secondary" className="text-xs">
                            {spec}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 pt-2 border-t border-border/50">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleActive(oracle.oracleId, oracle.isActive)}
                      className="gap-2"
                    >
                      {oracle.isActive ? (
                        <>
                          <PowerOff className="h-3 w-3" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <Power className="h-3 w-3" />
                          Activate
                        </>
                      )}
                    </Button>
                    <Button size="sm" variant="outline" className="gap-2">
                      <Edit className="h-3 w-3" />
                      Edit
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
