"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Clock, TrendingUp, TrendingDown } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { useCurrentAccount } from "@mysten/dapp-kit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface LimitOrderFormProps {
  marketId: string;
  currentPrice: number; // In basis points
}

export function LimitOrderForm({ marketId, currentPrice }: LimitOrderFormProps) {
  const account = useCurrentAccount();
  const { showToast } = useToast();

  const [orderType, setOrderType] = useState<"buy" | "sell">("buy");
  const [outcome, setOutcome] = useState<"yes" | "no">("yes");
  const [limitPrice, setLimitPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [expiresIn, setExpiresIn] = useState("24");
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    const limitPriceNum = parseFloat(limitPrice) * 100; // Convert to basis points

    if (limitPriceNum < 0 || limitPriceNum > 10000) {
      showToast("Limit price must be between 0 and 100%", "error");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/api/limit-orders/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marketId,
          userAddress: account.address,
          outcome,
          limitPrice: limitPriceNum,
          amount: parseFloat(amount) * 1_000_000_000, // Convert to smallest units
          orderType,
          expiresIn: parseInt(expiresIn),
        }),
      });

      if (res.ok) {
        showToast("Limit order created successfully!", "success");
        setLimitPrice("");
        setAmount("");
      } else {
        const error = await res.json();
        showToast(error.error || "Failed to create limit order", "error");
      }
    } catch (error) {
      console.error("Error creating limit order:", error);
      showToast("Failed to create limit order", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatPrice = (bps: number) => {
    return (bps / 100).toFixed(1);
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          Place Limit Order
        </CardTitle>
        <CardDescription>
          Set your desired price and execute automatically when met
        </CardDescription>
      </CardHeader>
      <CardContent>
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
            <Label htmlFor="limitPrice">
              Limit Price (%)
            </Label>
            <div className="relative">
              <Input
                id="limitPrice"
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder="e.g., 65.5"
                required
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                %
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Current price: {formatPrice(currentPrice)}%
            </p>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <Label htmlFor="amount">Amount (SUI)</Label>
            <Input
              id="amount"
              type="number"
              step="0.1"
              min="0.1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g., 10"
              required
            />
          </div>

          {/* Expiration */}
          <div className="space-y-2">
            <Label htmlFor="expiresIn">Expires In</Label>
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

          {/* Summary */}
          <div className="p-4 bg-muted/30 rounded-lg space-y-2">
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

          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full"
            disabled={!account || isSubmitting || !limitPrice || !amount}
          >
            {isSubmitting ? "Creating Order..." : `Place ${orderType.toUpperCase()} Order`}
          </Button>

          {!account && (
            <p className="text-xs text-center text-muted-foreground">
              Connect your wallet to place limit orders
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
