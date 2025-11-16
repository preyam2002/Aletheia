"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Sparkles, Calendar, DollarSign, AlertCircle, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function YieldingMarketForm() {
  const [statement, setStatement] = useState("");
  const [closeDays, setCloseDays] = useState("30");
  const [resolveDays, setResolveDays] = useState("31");
  const [liquidityParam, setLiquidityParam] = useState("100");
  const [initialFunding, setInitialFunding] = useState("0");
  const [isCreating, setIsCreating] = useState(false);

  const calculateDuration = () => {
    const days = parseInt(closeDays) || 0;
    return days;
  };

  const calculateEstimatedYield = () => {
    const days = calculateDuration();
    const apr = 5; // 5% APR
    const exampleBet = 100; // 100 SUI
    const timeInYears = days / 365;
    return (exampleBet * (apr / 100) * timeInYears).toFixed(2);
  };

  const isValidDuration = () => {
    return calculateDuration() >= 7;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidDuration()) {
      alert("Minimum market duration is 7 days for yield earning");
      return;
    }

    setIsCreating(true);

    try {
      // TODO: Implement actual market creation logic
      console.log("Creating yielding market:", {
        statement,
        closeDays,
        resolveDays,
        liquidityParam,
        initialFunding,
      });

      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));

      alert("Yielding market created successfully! (Note: Smart contract integration pending)");

      // Reset form
      setStatement("");
      setCloseDays("30");
      setResolveDays("31");
      setLiquidityParam("100");
      setInitialFunding("0");
    } catch (error) {
      console.error("Error creating market:", error);
      alert("Failed to create market. Please try again.");
    } finally {
      setIsCreating(false);
    }
  };

  const duration = calculateDuration();
  const estimatedYield = calculateEstimatedYield();
  const isValid = isValidDuration();

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Yield Info Banner */}
      <div className="p-4 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 rounded-lg border border-yellow-500/20">
        <div className="flex items-start gap-3">
          <Sparkles className="h-5 w-5 text-yellow-500 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-semibold mb-1 flex items-center gap-2">
              Yielding Market Benefits
              <Badge className="bg-gradient-to-r from-yellow-500 to-orange-500 text-white">
                5% APR
              </Badge>
            </h4>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>✓ Winners get: Market winnings + Yield earned</li>
              <li>✓ Losers get: Yield only (consolation prize!)</li>
              <li>✓ Minimum 7 days duration required</li>
              <li>✓ Automatic yield calculation based on deposit time</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Duration Validation Alert */}
      {!isValid && duration > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Yielding markets require a minimum duration of 7 days. Current duration: {duration} day{duration !== 1 ? 's' : ''}.
          </AlertDescription>
        </Alert>
      )}

      {/* Market Statement */}
      <div className="space-y-2">
        <Label htmlFor="statement">Market Question/Statement</Label>
        <Textarea
          id="statement"
          placeholder="e.g., Will Bitcoin reach $100,000 by the end of Q1 2025?"
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          required
          className="min-h-[100px]"
        />
        <p className="text-xs text-muted-foreground">
          Clear, specific questions work best for accurate oracle resolution
        </p>
      </div>

      {/* Market Duration */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="closeDays" className="flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Betting Closes In (Days)
          </Label>
          <Input
            id="closeDays"
            type="number"
            min="7"
            placeholder="30"
            value={closeDays}
            onChange={(e) => setCloseDays(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            Minimum: 7 days (for yield earning)
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="resolveDays" className="flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Oracle Resolves In (Days)
          </Label>
          <Input
            id="resolveDays"
            type="number"
            min="1"
            placeholder="31"
            value={resolveDays}
            onChange={(e) => setResolveDays(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            Should be after betting closes
          </p>
        </div>
      </div>

      {/* Liquidity Parameters */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="liquidityParam">Liquidity Parameter</Label>
          <Input
            id="liquidityParam"
            type="number"
            min="1"
            placeholder="100"
            value={liquidityParam}
            onChange={(e) => setLiquidityParam(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            Higher = more stable prices, less volatility
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="initialFunding" className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            Initial Funding (SUI)
          </Label>
          <Input
            id="initialFunding"
            type="number"
            min="0"
            step="0.01"
            placeholder="0"
            value={initialFunding}
            onChange={(e) => setInitialFunding(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Optional: Add initial liquidity
          </p>
        </div>
      </div>

      {/* Yield Preview */}
      {isValid && (
        <Card className="bg-gradient-to-br from-yellow-500/5 to-orange-500/5 border-yellow-500/20">
          <CardContent className="p-4">
            <h4 className="font-semibold mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-yellow-500" />
              Yield Preview
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-2xl font-bold text-yellow-500">
                  {duration} days
                </div>
                <div className="text-xs text-muted-foreground">Market Duration</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-500">
                  +{estimatedYield} SUI
                </div>
                <div className="text-xs text-muted-foreground">
                  Yield on 100 SUI bet @ 5% APR
                </div>
              </div>
            </div>
            <div className="mt-4 p-3 bg-muted/30 rounded text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-muted-foreground">Winners receive:</span>
                <span className="font-semibold text-green-500">Market Winnings + {estimatedYield} SUI yield</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Losers receive:</span>
                <span className="font-semibold text-yellow-500">{estimatedYield} SUI yield (consolation!)</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Submit Button */}
      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={!statement || !isValid || isCreating}
      >
        {isCreating ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Creating Yielding Market...
          </>
        ) : (
          <>
            <Sparkles className="mr-2 h-4 w-4" />
            Create Yielding Market
          </>
        )}
      </Button>

      {/* Info Note */}
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertDescription className="text-xs">
          <strong>Note:</strong> All bets automatically deposit to the yield vault and earn 5% APR.
          The yield is calculated based on your deposit time until market resolution.
          This feature is perfect for long-term predictions where users can earn passive income
          while waiting for the outcome!
        </AlertDescription>
      </Alert>
    </form>
  );
}
