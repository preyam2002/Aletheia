"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Lock, TrendingUp, TrendingDown, Eye, EyeOff, Shield, Info, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { useCurrentAccount, useSuiClient } from "@mysten/dapp-kit";
import { encryptEvidence } from "@/lib/seal";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface Oracle {
  oracleId: string;
  name: string;
  type: string;
  address: string;
  trustScore: number;
  accuracyRate: number;
}

interface SealedOrderFormProps {
  marketId: string;
  currentPrice: number; // In basis points
  oracleAddress?: string; // Deprecated: kept for backward compatibility
}

export function SealedOrderForm({ marketId, currentPrice, oracleAddress }: SealedOrderFormProps) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { showToast } = useToast();

  const [orderType, setOrderType] = useState<"buy" | "sell">("buy");
  const [outcome, setOutcome] = useState<"yes" | "no">("yes");
  const [limitPrice, setLimitPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [expiresIn, setExpiresIn] = useState("24");
  const [revealTime, setRevealTime] = useState("resolution"); // When to reveal the order
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [oracles, setOracles] = useState<Oracle[]>([]);
  const [selectedOracles, setSelectedOracles] = useState<string[]>([]);
  const [loadingOracles, setLoadingOracles] = useState(true);
  const [encryptionProgress, setEncryptionProgress] = useState<{ [key: string]: boolean }>({});

  useEffect(() => {
    fetchActiveOracles();
  }, []);

  const fetchActiveOracles = async () => {
    try {
      setLoadingOracles(true);
      const res = await fetch(`${API_URL}/api/oracles?isActive=true&sortBy=trust`);

      if (res.ok) {
        const data = await res.json();
        setOracles(data.oracles || []);

        // Auto-select top 3 oracles by trust score
        const topOracles = (data.oracles || []).slice(0, 3).map((o: Oracle) => o.address);
        setSelectedOracles(topOracles);
      }
    } catch (error) {
      console.error("Error fetching oracles:", error);
      showToast("Failed to load oracles", "error");
    } finally {
      setLoadingOracles(false);
    }
  };

  const toggleOracle = (oracleAddress: string) => {
    if (selectedOracles.includes(oracleAddress)) {
      setSelectedOracles(selectedOracles.filter(addr => addr !== oracleAddress));
    } else {
      setSelectedOracles([...selectedOracles, oracleAddress]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    if (!limitPrice || !amount) {
      showToast("Please fill in all fields", "error");
      return;
    }

    if (selectedOracles.length === 0) {
      showToast("Please select at least one oracle", "error");
      return;
    }

    const limitPriceNum = parseFloat(limitPrice) * 100; // Convert to basis points

    if (limitPriceNum < 0 || limitPriceNum > 10000) {
      showToast("Limit price must be between 0 and 100%", "error");
      return;
    }

    setIsSubmitting(true);
    setEncryptionProgress({});

    try {
      // Create order data to encrypt
      const orderData = {
        marketId,
        userAddress: account.address,
        outcome,
        limitPrice: limitPriceNum,
        amount: parseFloat(amount) * 1_000_000_000, // Convert to smallest units
        orderType,
        expiresIn: parseInt(expiresIn),
        revealTime,
        timestamp: Date.now(),
      };

      showToast(`Encrypting order for ${selectedOracles.length} oracle(s)...`, "info");

      // Encrypt for each selected oracle
      const oracleEncryptions = [];

      for (const oracleAddr of selectedOracles) {
        const oracle = oracles.find(o => o.address === oracleAddr);

        // Mark this oracle as being encrypted
        setEncryptionProgress(prev => ({ ...prev, [oracleAddr]: false }));

        try {
          const encryptedOrder = await encryptEvidence(
            JSON.stringify(orderData),
            oracleAddr,
            suiClient
          );

          oracleEncryptions.push({
            oracleAddress: oracleAddr,
            oracleName: oracle?.name || "Unknown Oracle",
            encryptedData: encryptedOrder.encryptedObject,
            encryptionKey: encryptedOrder.key,
            metadata: encryptedOrder.metadata,
          });

          // Mark this oracle as encrypted
          setEncryptionProgress(prev => ({ ...prev, [oracleAddr]: true }));
        } catch (error) {
          console.error(`Failed to encrypt for oracle ${oracleAddr}:`, error);
          throw new Error(`Encryption failed for ${oracle?.name || oracleAddr}`);
        }
      }

      showToast("Submitting encrypted order...", "info");

      // Submit encrypted order to backend
      const res = await fetch(`${API_URL}/api/sealed-orders/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marketId,
          userAddress: account.address,
          oracleEncryptions,
          revealTime,
          expiresIn: parseInt(expiresIn),
        }),
      });

      if (res.ok) {
        showToast("Sealed order created successfully! 🔒", "success");
        setLimitPrice("");
        setAmount("");
        setEncryptionProgress({});
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to create sealed order", "error");
      }
    } catch (error: any) {
      console.error("Error creating sealed order:", error);
      showToast(`Failed to create sealed order: ${error.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatPrice = (bps: number) => {
    return (bps / 100).toFixed(1);
  };

  return (
    <Card className="glassmorphic border-primary/30 shadow-xl">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary animate-pulse" />
            <div>
              <CardTitle>Place Sealed Order</CardTitle>
              <CardDescription className="mt-1">
                Privacy-preserving orders encrypted with SEAL
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="gap-1.5 border-primary/50">
            <Shield className="h-3 w-3 text-primary" />
            Private
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <Alert className="mb-4 border-blue-500/30 bg-blue-500/5">
          <Info className="h-4 w-4 text-blue-500" />
          <AlertDescription className="text-xs">
            <strong>Sealed orders</strong> are encrypted and hidden from other traders until revelation.
            Selected oracles can decrypt and match these orders at the specified time.
          </AlertDescription>
        </Alert>

        {/* Oracle Selection */}
        <div className="mb-6 space-y-3">
          <Label className="text-sm font-semibold">Select Oracles (Multi-Oracle Encryption)</Label>
          <p className="text-xs text-muted-foreground mb-3">
            Your order will be encrypted separately for each selected oracle. More oracles = better redundancy.
          </p>

          {loadingOracles ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : oracles.length === 0 ? (
            <Alert className="border-yellow-500/30 bg-yellow-500/5">
              <Info className="h-4 w-4 text-yellow-500" />
              <AlertDescription className="text-xs">
                No active oracles available. Please contact admin to activate oracles.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {oracles.map((oracle) => (
                <button
                  key={oracle.oracleId}
                  type="button"
                  onClick={() => toggleOracle(oracle.address)}
                  className={`flex items-center justify-between p-3 rounded-lg border transition ${
                    selectedOracles.includes(oracle.address)
                      ? "border-primary bg-primary/10"
                      : "border-muted bg-muted/30 hover:border-muted-foreground/30"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                        selectedOracles.includes(oracle.address)
                          ? "border-primary bg-primary"
                          : "border-muted-foreground"
                      }`}
                    >
                      {selectedOracles.includes(oracle.address) && (
                        <CheckCircle2 className="w-3 h-3 text-primary-foreground" />
                      )}
                    </div>
                    <div className="text-left">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">{oracle.name}</span>
                        <Badge
                          variant="outline"
                          className={`text-xs ${
                            oracle.type === "ai"
                              ? "border-blue-500/50 text-blue-500"
                              : oracle.type === "admin"
                              ? "border-purple-500/50 text-purple-500"
                              : "border-green-500/50 text-green-500"
                          }`}
                        >
                          {oracle.type.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Trust: {oracle.trustScore.toFixed(0)} | Accuracy: {oracle.accuracyRate.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  {encryptionProgress[oracle.address] !== undefined && (
                    <div className="flex items-center gap-2">
                      {encryptionProgress[oracle.address] ? (
                        <Badge variant="outline" className="border-green-500/50 text-green-500 gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Encrypted
                        </Badge>
                      ) : (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
                      )}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
            <span>{selectedOracles.length} oracle{selectedOracles.length !== 1 ? "s" : ""} selected</span>
            {selectedOracles.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOracles([])}
                className="text-primary hover:underline"
              >
                Deselect all
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Order Type Tabs */}
          <Tabs value={orderType} onValueChange={(v) => setOrderType(v as "buy" | "sell")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="buy" className="gap-2">
                <TrendingUp className="h-4 w-4" />
                Buy
              </TabsTrigger>
              <TabsTrigger value="sell" className="gap-2">
                <TrendingDown className="h-4 w-4" />
                Sell
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Outcome Selection */}
          <div className="space-y-2">
            <Label>Outcome</Label>
            <Tabs value={outcome} onValueChange={(v) => setOutcome(v as "yes" | "no")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="yes">
                  <Badge variant="outline" className="text-green-500 border-green-500">
                    YES
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="no">
                  <Badge variant="outline" className="text-red-500 border-red-500">
                    NO
                  </Badge>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* Limit Price */}
          <div className="space-y-2">
            <Label htmlFor="sealedLimitPrice">
              Limit Price (%)
            </Label>
            <div className="relative">
              <Input
                id="sealedLimitPrice"
                type={showDetails ? "number" : "password"}
                step="0.1"
                min="0"
                max="100"
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder={showDetails ? "e.g., 65.5" : "••••"}
                required
              />
              <button
                type="button"
                onClick={() => setShowDetails(!showDetails)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showDetails ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Current price: {formatPrice(currentPrice)}% • Your order is hidden
            </p>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <Label htmlFor="sealedAmount">Amount (SUI)</Label>
            <Input
              id="sealedAmount"
              type={showDetails ? "number" : "password"}
              step="0.1"
              min="0.1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={showDetails ? "e.g., 10" : "••••"}
              required
            />
          </div>

          {/* Expiration */}
          <div className="space-y-2">
            <Label htmlFor="sealedExpiresIn">Expires In</Label>
            <Select value={expiresIn} onValueChange={setExpiresIn}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 hour</SelectItem>
                <SelectItem value="6">6 hours</SelectItem>
                <SelectItem value="24">24 hours</SelectItem>
                <SelectItem value="72">3 days</SelectItem>
                <SelectItem value="168">1 week</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Reveal Time */}
          <div className="space-y-2">
            <Label htmlFor="revealTime">Reveal Orders</Label>
            <Select value={revealTime} onValueChange={setRevealTime}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="immediate">Immediately after matching</SelectItem>
                <SelectItem value="resolution">At market resolution</SelectItem>
                <SelectItem value="never">Never (fully private)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              When should your order details become public?
            </p>
          </div>

          {/* Summary - Only show if details are visible */}
          {showDetails && (
            <div className="p-4 bg-muted/30 rounded-lg space-y-2 border border-primary/20">
              <div className="flex items-center gap-2 mb-2">
                <Lock className="h-3 w-3 text-primary" />
                <span className="text-xs font-semibold text-primary">Encrypted Order Preview</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Order Type:</span>
                <span className="font-medium">
                  {orderType.toUpperCase()} {outcome.toUpperCase()}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Limit Price:</span>
                <span className="font-medium">{limitPrice || "—"}%</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Amount:</span>
                <span className="font-medium">{amount || "—"} SUI</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Expires:</span>
                <span className="font-medium">
                  {expiresIn} hour{expiresIn !== "1" ? "s" : ""}
                </span>
              </div>
            </div>
          )}

          {/* Privacy Notice */}
          <Alert className="border-green-500/30 bg-green-500/5">
            <Shield className="h-4 w-4 text-green-500" />
            <AlertDescription className="text-xs">
              <strong>Privacy guaranteed:</strong> Your order details are encrypted with SEAL for{" "}
              {selectedOracles.length} oracle{selectedOracles.length !== 1 ? "s" : ""}.
              {selectedOracles.length > 0 && (
                <>
                  {" "}Only selected oracles can decrypt and match orders. Each oracle receives a separate encrypted copy
                  for redundancy and distributed trust.
                </>
              )}
            </AlertDescription>
          </Alert>

          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full gap-2"
            disabled={!account || isSubmitting || !limitPrice || !amount || selectedOracles.length === 0}
          >
            <Lock className="h-4 w-4" />
            {isSubmitting
              ? `Encrypting for ${selectedOracles.length} oracle(s)...`
              : `Place Sealed ${orderType.toUpperCase()} Order`}
          </Button>

          {!account && (
            <p className="text-xs text-center text-muted-foreground">
              Connect your wallet to place sealed orders
            </p>
          )}
          {account && selectedOracles.length === 0 && (
            <p className="text-xs text-center text-yellow-500">
              Please select at least one oracle to encrypt your order
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
