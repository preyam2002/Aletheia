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
import { extractTransactionError, isTransactionSuccessful, extractTransactionResultError } from "@/lib/utils";
import { useTransactionError } from "@/contexts/TransactionErrorContext";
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
  const { showError: showTransactionError } = useTransactionError();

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
      const liquidityParamSUI = parseFloat(formData.liquidityParam);
      const initialFundingAmount = parseFloat(formData.initialFunding);
      
      // Validate numeric inputs
      if (isNaN(liquidityParamSUI) || liquidityParamSUI <= 0) {
        showToast(
          "Invalid liquidity parameter. Please enter a valid number",
          "error"
        );
        setIsSubmitting(false);
        return;
      }

      // Convert liquidity parameter from SUI to MIST
      // Contract expects: MIN = 1,000,000 MIST (0.001 SUI), MAX = 10,000,000,000,000 MIST (10,000 SUI)
      const liquidityParam = Math.floor(liquidityParamSUI * 1_000_000_000);
      
      // Validate liquidity parameter is within contract limits
      const MIN_LIQUIDITY_PARAM_MIST = 1_000_000; // 0.001 SUI
      const MAX_LIQUIDITY_PARAM_MIST = 10_000_000_000_000; // 10,000 SUI
      
      if (liquidityParam < MIN_LIQUIDITY_PARAM_MIST) {
        showToast(
          `Liquidity parameter must be at least ${MIN_LIQUIDITY_PARAM_MIST / 1_000_000_000} SUI (0.001 SUI)`,
          "error"
        );
        setIsSubmitting(false);
        return;
      }
      
      if (liquidityParam > MAX_LIQUIDITY_PARAM_MIST) {
        showToast(
          `Liquidity parameter must be at most ${MAX_LIQUIDITY_PARAM_MIST / 1_000_000_000} SUI (10,000 SUI)`,
          "error"
        );
        setIsSubmitting(false);
        return;
      }
      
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
            
            // Check if transaction actually succeeded
            if (!isTransactionSuccessful(result)) {
              const errorMessage = extractTransactionResultError(result) || "Transaction failed on-chain";
              console.error("Transaction failed on-chain:", errorMessage);
              showTransactionError(new Error(errorMessage), "Transaction Failed - Create Market");
              setIsSubmitting(false);
              setUploadProgress(0);
              setCurrentStep("");
              return;
            }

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
            showTransactionError(error, "Transaction Failed - Create Market");
            setIsSubmitting(false);
            setUploadProgress(0);
            setCurrentStep("");
          },
        }
      );
    } catch (error: any) {
      console.error("Error in LMSR market creation flow:", error);
      showTransactionError(error, "Transaction Failed - Create Market");
      setIsSubmitting(false);
      setUploadProgress(0);
      setCurrentStep("");
    }
  };

  // Calculate max loss based on liquidity parameter
  const maxLoss = (parseInt(formData.liquidityParam) * 0.693).toFixed(0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>CREATE NEW LMSR MARKET</CardTitle>
        <p className="brutalist-mono text-xs uppercase opacity-60">
          LMSR MARKETS HAVE BOUNDED, PREDICTABLE LOSSES AND AUTOMATIC PRICE BALANCING
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-3">
            <Label htmlFor="statement">CLAIM STATEMENT</Label>
            <Input
              id="statement"
              type="text"
              value={formData.statement}
              onChange={(e) =>
                setFormData({ ...formData, statement: e.target.value })
              }
              placeholder="E.G., BITCOIN WILL REACH $100K BY END OF 2024"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <Label htmlFor="liquidityParam">LIQUIDITY PARAMETER (B) IN SUI</Label>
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
                min="0.001"
                max="10000"
                step="0.001"
              />
              <p className="brutalist-mono text-xs uppercase opacity-60">
                HIGHER = MORE LIQUIDITY, MORE SUBSIDY NEEDED
              </p>
            </div>

            <div className="space-y-3">
              <Label htmlFor="initialFunding">INITIAL FUNDING (SUI)</Label>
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
              <p className="brutalist-mono text-xs uppercase opacity-60">
                MAX LOSS: ~{maxLoss} SUI (0.001 - 1000 SUI RANGE)
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <Label htmlFor="category">CATEGORY</Label>
            <Input
              id="category"
              type="text"
              value={formData.category}
              onChange={(e) =>
                setFormData({ ...formData, category: e.target.value })
              }
              placeholder="E.G., CRYPTO, POLITICS, SPORTS"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-3">
            <Label htmlFor="resolveTime">RESOLVE DATE (ORACLE RESOLVES)</Label>
            <DatePicker
              id="resolveTime"
              value={formData.resolveTime}
              onChange={(value) =>
                setFormData({ ...formData, resolveTime: value })
              }
              placeholder="SELECT RESOLVE DATE"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-3">
            <Label htmlFor="evidence">EVIDENCE (TEXT)</Label>
            <Textarea
              id="evidence"
              value={formData.evidence}
              onChange={(e) =>
                setFormData({ ...formData, evidence: e.target.value })
              }
              placeholder="PROVIDE EVIDENCE OR CONTEXT FOR THIS CLAIM..."
              required
              className="min-h-[100px]"
              disabled={isSubmitting}
            />
          </div>

          {isSubmitting && (
            <div className="space-y-3 p-4 border-4 border-foreground">
              <div className="flex items-center justify-between brutalist-mono text-xs uppercase font-bold">
                <span>{currentStep}</span>
                <span>{uploadProgress}%</span>
              </div>
              <Progress value={uploadProgress} className="h-3" />
            </div>
          )}

          <div className="p-6 border-4 border-foreground bg-background">
            <p className="brutalist-mono text-sm font-bold uppercase mb-4">LMSR MARKET SUMMARY:</p>
            <ul className="space-y-2 brutalist-mono text-xs uppercase">
              <li className="border-b-2 border-foreground pb-2">• LIQUIDITY: {formData.liquidityParam} (B PARAMETER)</li>
              <li className="border-b-2 border-foreground pb-2">• MAX LOSS: ~{maxLoss} SUI</li>
              <li className="border-b-2 border-foreground pb-2">• INITIAL FUNDING: {formData.initialFunding} SUI</li>
              <li className="border-b-2 border-foreground pb-2">• AUTOMATIC PRICE BALANCING (YES + NO = 100%)</li>
              <li>• BOUNDED, PREDICTABLE LOSSES</li>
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
                {currentStep || "PROCESSING..."}
              </span>
            ) : account ? (
              "CREATE LMSR MARKET"
            ) : (
              "CONNECT WALLET TO CREATE"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
