"use client";

import { useState } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Badge } from "@/components/ui/badge";
import { Plus, X, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/useToast";
import { useTransactionError } from "@/contexts/TransactionErrorContext";

const MULTI_OUTCOME_PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";

export function MultiOutcomeMarketForm() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { showError: showTransactionError } = useTransactionError();

  const [statement, setStatement] = useState("");
  const [outcomes, setOutcomes] = useState<string[]>(["", "", ""]);
  const [closeTime, setCloseTime] = useState("");
  const [resolveTime, setResolveTime] = useState("");
  const [evidence, setEvidence] = useState("");
  const [liquidityParam, setLiquidityParam] = useState("1000");
  const [initialFunding, setInitialFunding] = useState("700");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const addOutcome = () => {
    if (outcomes.length < 10) {
      setOutcomes([...outcomes, ""]);
    }
  };

  const removeOutcome = (index: number) => {
    if (outcomes.length > 2) {
      setOutcomes(outcomes.filter((_, i) => i !== index));
    }
  };

  const updateOutcome = (index: number, value: string) => {
    const newOutcomes = [...outcomes];
    newOutcomes[index] = value;
    setOutcomes(newOutcomes);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    // Validate outcomes
    const filledOutcomes = outcomes.filter(o => o.trim().length > 0);
    if (filledOutcomes.length < 2) {
      showToast("Please provide at least 2 outcome options", "error");
      return;
    }

    setIsSubmitting(true);

    try {
      // Prepare timestamps
      const closeDate = new Date(closeTime);
      closeDate.setHours(23, 59, 59, 999);
      const closeTimeMs = closeDate.getTime();

      const resolveDate = new Date(resolveTime);
      resolveDate.setHours(23, 59, 59, 999);
      const resolveTimeMs = resolveDate.getTime();

      if (resolveTimeMs <= closeTimeMs) {
        showToast("Resolve time must be after close time", "error");
        setIsSubmitting(false);
        return;
      }

      // Create transaction
      const tx = new Transaction();

      // Split SUI for initial funding
      const fundingSUI = Math.floor(parseFloat(initialFunding) * 1_000_000_000);
      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      // Note: This requires the AdminCap - in production, check if user has admin cap
      // For now, this will fail if user doesn't have AdminCap
      tx.moveCall({
        target: `${MULTI_OUTCOME_PACKAGE_ID}::multi_outcome_lmsr::create_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', filledOutcomes),
          tx.pure.u64(closeTimeMs),
          tx.pure.u64(resolveTimeMs),
          tx.pure.string(evidence),
          tx.pure.u64(parseInt(liquidityParam)),
          tx.pure.string("general"),
          fundingCoin,
          // tx.object(ADMIN_CAP_ID), // User must own AdminCap
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast("Multi-outcome market created successfully!", "success");
            // Reset form
            setStatement("");
            setOutcomes(["", "", ""]);
            setEvidence("");
            setCloseTime("");
            setResolveTime("");
            setIsSubmitting(false);
          },
          onError: (error) => {
            console.error("Error creating market:", error);
            showTransactionError(error, "Transaction Failed - Create Multi-Outcome Market");
            setIsSubmitting(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to create market: " + error.message, "error");
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle>Create Multi-Outcome Market</CardTitle>
        <p className="text-sm text-muted-foreground">
          Create a market with 2-10 possible outcomes
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Statement */}
          <div className="space-y-2">
            <Label htmlFor="statement">Market Statement / Question</Label>
            <Input
              id="statement"
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="e.g., Which team will win the championship?"
              required
              disabled={isSubmitting}
            />
          </div>

          {/* Outcomes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Outcome Options ({outcomes.filter(o => o.trim()).length}/10)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addOutcome}
                disabled={outcomes.length >= 10 || isSubmitting}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Option
              </Button>
            </div>

            {outcomes.map((outcome, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={outcome}
                  onChange={(e) => updateOutcome(index, e.target.value)}
                  placeholder={`Option ${index + 1}`}
                  required={index < 2}
                  disabled={isSubmitting}
                />
                {outcomes.length > 2 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeOutcome(index)}
                    disabled={isSubmitting}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}

            {outcomes.filter(o => o.trim()).length < 2 && (
              <Alert variant="default">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  At least 2 outcomes are required
                </AlertDescription>
              </Alert>
            )}
          </div>

          {/* Liquidity & Funding */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="liquidityParam">Liquidity Parameter (b)</Label>
              <Input
                id="liquidityParam"
                type="number"
                value={liquidityParam}
                onChange={(e) => setLiquidityParam(e.target.value)}
                placeholder="1000"
                required
                disabled={isSubmitting}
                min="100"
                step="100"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="initialFunding">Initial Funding (SUI)</Label>
              <Input
                id="initialFunding"
                type="number"
                value={initialFunding}
                onChange={(e) => setInitialFunding(e.target.value)}
                placeholder="700"
                required
                disabled={isSubmitting}
                min="0.001"
                step="0.001"
              />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="closeTime">Close Date</Label>
              <DatePicker
                id="closeTime"
                value={closeTime}
                onChange={(value) => setCloseTime(value)}
                placeholder="Select close date"
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="resolveTime">Resolve Date</Label>
              <DatePicker
                id="resolveTime"
                value={resolveTime}
                onChange={(value) => setResolveTime(value)}
                placeholder="Select resolve date"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Evidence */}
          <div className="space-y-2">
            <Label htmlFor="evidence">Evidence / Context</Label>
            <Textarea
              id="evidence"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Provide context or evidence for resolution..."
              required
              disabled={isSubmitting}
              rows={4}
            />
          </div>

          {/* Admin Notice */}
          <Alert variant="default">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              <strong>Admin Only:</strong> You must have an Admin Capability to create markets.
              Contact the platform administrator if you need access.
            </AlertDescription>
          </Alert>

          {/* Summary */}
          <div className="p-4 bg-muted/50 rounded-lg border text-sm">
            <p className="font-semibold mb-2">Multi-Outcome Market Summary:</p>
            <ul className="space-y-1 text-muted-foreground">
              <li>• Outcomes: {outcomes.filter(o => o.trim()).length}</li>
              <li>• Liquidity: {liquidityParam} (b parameter)</li>
              <li>• Funding: {initialFunding} SUI</li>
              <li>• Winner gets: 1 SUI per share</li>
            </ul>
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creating Market..." : "Create Multi-Outcome Market"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
