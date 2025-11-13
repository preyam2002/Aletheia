"use client";

import { useState } from "react";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { uploadToWalrus } from "@/lib/walrus";
import { useToast } from "@/hooks/useToast";
import { extractTransactionError } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";

export function CreateMarketForm() {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    statement: "",
    category: "",
    resolveTime: "",
    evidence: "",
    liquidityParam: "1000", // Default b=1000
    initialFunding: "1", // Default 1 SUI for b=1000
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

    // Validate initial funding
    const initialFundingAmount = parseFloat(formData.initialFunding);
    if (initialFundingAmount < 0.001) {
      showToast("Initial funding must be at least 0.001 SUI", "error");
      return;
    }
    if (initialFundingAmount > 1000) {
      showToast("Initial funding cannot exceed 1000 SUI", "error");
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setCurrentStep("Preparing data...");

    try {
      // Convert dates to milliseconds (start of day)
      const resolveDate = new Date(formData.resolveTime);
      resolveDate.setHours(0, 0, 0, 0);
      const resolveTime = resolveDate.getTime();

      // Set closeTime to be the same as resolveTime (no separate close date)
      const closeTime = resolveTime;

      // Prepare evidence data
      setCurrentStep("Preparing evidence...");
      setUploadProgress(10);
      const evidenceData = JSON.stringify({
        statement: formData.statement,
        category: formData.category,
        evidence: formData.evidence,
        creator: account.address,
        timestamp: Date.now(),
        marketType: "LMSR",
      });

      // Upload evidence to Walrus (plain text, no encryption)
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
      const liquidityParam = parseInt(formData.liquidityParam);
      const initialFundingAmount = parseFloat(formData.initialFunding);
      const fundingSUI = Math.floor(initialFundingAmount * 1_000_000_000);

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      // Create LMSR market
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

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(10_000_000); // 0.01 SUI

      setCurrentStep("Waiting for wallet approval...");
      setUploadProgress(80);
      signAndExecute(
        {
          transaction: tx,
        },
        {
          onSuccess: (result) => {
            console.log("LMSR Market created:", result);
            setCurrentStep("Finalizing...");
            setUploadProgress(100);
            showToast("LMSR Market created successfully!", "success");
            // Reset form
            setFormData({
              statement: "",
              category: "",
              resolveTime: "",
              evidence: "",
              liquidityParam: "1000",
              initialFunding: "1",
            });
            setTimeout(() => {
              setIsSubmitting(false);
              setUploadProgress(0);
              setCurrentStep("");
            }, 1000);
          },
          onError: (error) => {
            console.error("Error creating LMSR market:", error);
            const errorMessage = extractTransactionError(error);
            showToast(errorMessage, "error");
            setIsSubmitting(false);
            setUploadProgress(0);
            setCurrentStep("");
          },
        }
      );
    } catch (error: any) {
      console.error("Error in LMSR market creation flow:", error);
      const errorMessage = extractTransactionError(error);
      showToast(errorMessage, "error");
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
            <Label htmlFor="statement">Claim Statement</Label>
            <Input
              id="statement"
              type="text"
              value={formData.statement}
              onChange={(e) =>
                setFormData({ ...formData, statement: e.target.value })
              }
              placeholder="e.g., Bitcoin will reach $100k by end of 2024"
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
                placeholder="1"
                required
                disabled={isSubmitting}
                min="0.001"
                max="1000"
                step="0.001"
              />
              <p className="text-xs text-muted-foreground">
                Max loss: ~{maxLoss} SUI (0.001 - 1000 SUI range)
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <Input
              id="category"
              type="text"
              value={formData.category}
              onChange={(e) =>
                setFormData({ ...formData, category: e.target.value })
              }
              placeholder="e.g., Crypto, Politics, Sports"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="resolveTime">Resolve Date (Oracle Resolves)</Label>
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
