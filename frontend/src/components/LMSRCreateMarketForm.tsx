"use client";

import { useState } from "react";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { uploadToWalrus } from "@/lib/walrus";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";

export function LMSRCreateMarketForm() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    statement: "",
    closeTime: "",
    resolveTime: "",
    evidence: "",
    liquidityParam: "1000", // Default b=1000
    initialFunding: "700", // Default ~700 SUI for b=1000
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setCurrentStep("Preparing data...");

    try {
      // Validate date inputs
      if (!formData.closeTime || !formData.resolveTime) {
        showToast("Please select both close and resolve dates", "error");
        setIsSubmitting(false);
        return;
      }

      // Convert dates to milliseconds
      const closeDate = new Date(formData.closeTime);
      const resolveDate = new Date(formData.resolveTime);

      // Validate dates are valid
      if (isNaN(closeDate.getTime()) || isNaN(resolveDate.getTime())) {
        showToast("Invalid date selected. Please select valid dates", "error");
        setIsSubmitting(false);
        return;
      }

      closeDate.setHours(23, 59, 59, 999);
      const closeTime = closeDate.getTime();

      resolveDate.setHours(23, 59, 59, 999);
      const resolveTime = resolveDate.getTime();

      // Validate timestamps are valid numbers
      if (isNaN(closeTime) || isNaN(resolveTime)) {
        showToast("Invalid date conversion. Please try again", "error");
        setIsSubmitting(false);
        return;
      }

      if (resolveTime <= closeTime) {
        showToast("Resolve time must be after close time", "error");
        setIsSubmitting(false);
        return;
      }

      // Prepare evidence data
      setCurrentStep("Preparing evidence...");
      setUploadProgress(10);
      const evidenceData = JSON.stringify({
        statement: formData.statement,
        evidence: formData.evidence,
        creator: account.address,
        timestamp: Date.now(),
        marketType: "LMSR",
      });

      // Upload evidence to Walrus
      setCurrentStep("Uploading evidence to Walrus...");
      setUploadProgress(30);
      console.log("📦 Uploading evidence to Walrus...");
      const walrusResult = await uploadToWalrus(evidenceData);
      const walrusBlobId = walrusResult.cid;
      setUploadProgress(60);

      console.log("✅ Evidence uploaded:", walrusBlobId);

      setCurrentStep("Building LMSR transaction...");
      setUploadProgress(70);
      const tx = new Transaction();

      // Split SUI for initial funding
      const liquidityParam = parseInt(formData.liquidityParam, 10);
      const initialFundingAmount = parseFloat(formData.initialFunding);

      // Validate numeric inputs
      if (isNaN(liquidityParam) || liquidityParam <= 0) {
        showToast(
          "Invalid liquidity parameter. Please enter a valid number",
          "error"
        );
        setIsSubmitting(false);
        return;
      }

      if (isNaN(initialFundingAmount) || initialFundingAmount <= 0) {
        showToast(
          "Invalid initial funding amount. Please enter a valid number",
          "error"
        );
        setIsSubmitting(false);
        return;
      }

      const fundingSUI = Math.floor(initialFundingAmount * 1_000_000_000);

      // Validate funding amount is valid
      if (isNaN(fundingSUI) || fundingSUI <= 0) {
        showToast(
          "Invalid funding amount calculation. Please check your input",
          "error"
        );
        setIsSubmitting(false);
        return;
      }

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_simple::create_market`,
        arguments: [
          tx.pure.string(formData.statement),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusBlobId),
          tx.pure.u64(liquidityParam),
          fundingCoin,
        ],
      });

      setCurrentStep("Waiting for wallet approval...");
      setUploadProgress(80);
      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (result) => {
            console.log("LMSR Market created:", result);
            setCurrentStep("Finalizing...");
            setUploadProgress(100);
            showToast("LMSR Market created successfully!", "success");
            // Reset form
            setFormData({
              statement: "",
              closeTime: "",
              resolveTime: "",
              evidence: "",
              liquidityParam: "1000",
              initialFunding: "700",
            });
            setTimeout(() => {
              setIsSubmitting(false);
              setUploadProgress(0);
              setCurrentStep("");
            }, 1000);
          },
          onError: (error) => {
            console.error("Error creating LMSR market:", error);
            showToast("Error creating market: " + error.message, "error");
            setIsSubmitting(false);
            setUploadProgress(0);
            setCurrentStep("");
          },
        }
      );
    } catch (error: any) {
      console.error("Error in LMSR market creation flow:", error);
      showToast("Failed to create market: " + error.message, "error");
      setIsSubmitting(false);
      setUploadProgress(0);
      setCurrentStep("");
    }
  };

  // Calculate max loss based on liquidity parameter
  const maxLoss = (parseInt(formData.liquidityParam) * 0.693).toFixed(0);

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle>Create New LMSR Market</CardTitle>
        <p className="text-sm text-muted-foreground">
          LMSR markets have bounded, predictable losses and automatic price
          balancing
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="statement">Market Statement</Label>
            <Input
              id="statement"
              type="text"
              value={formData.statement}
              onChange={(e) =>
                setFormData({ ...formData, statement: e.target.value })
              }
              placeholder="e.g., Bitcoin will reach $100k by end of 2025"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="liquidityParam">Liquidity Parameter (b)</Label>
              <Input
                id="liquidityParam"
                type="number"
                value={formData.liquidityParam}
                onChange={(e) =>
                  setFormData({ ...formData, liquidityParam: e.target.value })
                }
                placeholder="1000"
                required
                disabled={isSubmitting}
                min="100"
                step="100"
              />
              <p className="text-xs text-muted-foreground">
                Higher = more liquidity, more subsidy needed
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="initialFunding">Initial Funding (SUI)</Label>
              <Input
                id="initialFunding"
                type="number"
                value={formData.initialFunding}
                onChange={(e) =>
                  setFormData({ ...formData, initialFunding: e.target.value })
                }
                placeholder="700"
                required
                disabled={isSubmitting}
                min="0.001"
                step="0.001"
              />
              <p className="text-xs text-muted-foreground">
                Max loss: ~{maxLoss} SUI
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="closeTime">Close Date (Trading Stops)</Label>
              <DatePicker
                id="closeTime"
                value={formData.closeTime}
                onChange={(value) =>
                  setFormData({ ...formData, closeTime: value })
                }
                placeholder="Select close date"
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="resolveTime">
                Resolve Date (Oracle Resolves)
              </Label>
              <DatePicker
                id="resolveTime"
                value={formData.resolveTime}
                onChange={(value) =>
                  setFormData({ ...formData, resolveTime: value })
                }
                placeholder="Select resolve date"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="evidence">Evidence (Text)</Label>
            <Textarea
              id="evidence"
              value={formData.evidence}
              onChange={(e) =>
                setFormData({ ...formData, evidence: e.target.value })
              }
              placeholder="Provide evidence or context for this claim..."
              required
              className="min-h-[100px]"
              disabled={isSubmitting}
            />
          </div>

          {isSubmitting && (
            <div className="space-y-2 mb-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{currentStep}</span>
                <span className="text-muted-foreground">{uploadProgress}%</span>
              </div>
              <Progress value={uploadProgress} className="h-2" />
            </div>
          )}

          <div className="p-4 bg-muted/50 rounded-lg border text-sm">
            <p className="font-semibold mb-2">LMSR Market Summary:</p>
            <ul className="space-y-1 text-muted-foreground">
              <li>• Liquidity: {formData.liquidityParam} (b parameter)</li>
              <li>• Max Loss: ~{maxLoss} SUI</li>
              <li>• Initial Funding: {formData.initialFunding} SUI</li>
              <li>• Automatic price balancing (YES + NO = 100%)</li>
              <li>• Bounded, predictable losses</li>
            </ul>
          </div>

          <Button
            type="submit"
            disabled={!account || isSubmitting}
            className="w-full"
            size="lg"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <Spinner size="sm" />
                {currentStep || "Processing..."}
              </span>
            ) : account ? (
              "Create LMSR Market"
            ) : (
              "Connect Wallet to Create"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
