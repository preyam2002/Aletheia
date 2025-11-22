"use client";

import { useState, useEffect } from "react";

import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { uploadToWalrus } from "@/lib/walrus";
import { useToast } from "@/hooks/useToast";
import { useTransactionError } from "@/contexts/TransactionErrorContext";
import { isTransactionSuccessful, extractTransactionResultError } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { MediaUploadWithMetadata } from "./MediaUploadWithMetadata";
import { type MediaMetadata, formatMetadataForDisplay } from "@/lib/mediaMetadata";
import { encryptEvidence } from "@/lib/seal";
import { suiClient } from "@/lib/suiClient";

export function LMSRCreateMarketForm() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { showError: showTransactionError } = useTransactionError();
  

  // Calculate default dates: close in 10 minutes, resolve in 15 minutes
  const getDefaultDates = () => {
    const now = new Date();
    const closeDate = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes from now
    const resolveDate = new Date(now.getTime() + 15 * 60 * 1000); // 15 minutes from now
    return {
      closeTime: closeDate.toISOString(),
      resolveTime: resolveDate.toISOString(),
    };
  };

  const [marketType, setMarketType] = useState<"text" | "media">("text");
  const [formData, setFormData] = useState(() => {
    const dates = getDefaultDates();
    return {
      statement: "",
      closeTime: dates.closeTime,
      resolveTime: dates.resolveTime,
      evidence: "",
      liquidityParam: "1", // Default b=1
      initialFunding: "1", // Default sui=1
    };
  });
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaMetadata, setMediaMetadata] = useState<MediaMetadata | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>("");

  // Calculate minimum required initial funding for binary market (ln(2) ≈ 0.693)
  const calculateMinimumFunding = () => {
    const liquiditySUI = parseFloat(formData.liquidityParam);
    if (!liquiditySUI || liquiditySUI < 0.001 || isNaN(liquiditySUI)) return 0;
    return liquiditySUI * 0.693; // C = b * ln(2) for binary market
  };

  const minRequiredFunding = calculateMinimumFunding();
  const currentFunding = parseFloat(formData.initialFunding) || 0;

  // Load data from AI suggestion query parameters
  useEffect(() => {
    // Get query params from URL in a safe way (avoid useSearchParams SSR issue)
    if (typeof window === 'undefined') return;
    
    const params = new URLSearchParams(window.location.search);
    const statement = params.get('statement');
    const description = params.get('description');
    const duration = params.get('duration');

    if (statement) {
      const durationDays = duration ? parseInt(duration) : 30;
      const closeDate = new Date();
      closeDate.setDate(closeDate.getDate() + durationDays);

      const resolveDate = new Date(closeDate);
      resolveDate.setDate(resolveDate.getDate() + 7); // 7 days after close for resolution

      setFormData(prev => ({
        ...prev,
        statement: statement,
        evidence: description || "",
        closeTime: closeDate.toISOString().split('T')[0],
        resolveTime: resolveDate.toISOString().split('T')[0],
      }));

      showToast("Form pre-filled from AI suggestion", "success");
    }
  }, [showToast]);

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

      // Use the time selected by the user
      const closeTime = closeDate.getTime();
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

      let evidenceData: string;
      let mediaBlobId: string | null = null;

      if (marketType === "media" && mediaFile && mediaMetadata) {
        // Upload media file to Walrus first
        setCurrentStep("Uploading media file to Walrus...");
        const mediaArrayBuffer = await mediaFile.arrayBuffer();
        const mediaBlob = new Blob([mediaArrayBuffer], { type: mediaFile.type });
        const mediaFormData = new FormData();
        mediaFormData.append("file", mediaBlob);

        const mediaUploadResponse = await fetch("/api/walrus/upload", {
          method: "POST",
          body: mediaFormData,
        });

        if (!mediaUploadResponse.ok) {
          throw new Error("Failed to upload media to Walrus");
        }

        const mediaResult = await mediaUploadResponse.json();
        mediaBlobId = mediaResult.cid;
        setUploadProgress(20);

        // Get oracle address for SEAL encryption
        const oracleAddress = process.env.NEXT_PUBLIC_ORACLE_ADDRESS;
        if (!oracleAddress) {
          throw new Error("Oracle address not configured");
        }

        // Encrypt metadata with SEAL for oracle-only access
        setCurrentStep("Encrypting metadata with SEAL...");
        const metadataJson = formatMetadataForDisplay(mediaMetadata);
        const encryptedMetadata = await encryptEvidence(metadataJson, oracleAddress, suiClient);

        // Upload encrypted metadata to Walrus
        const encryptedBlob = new Blob([JSON.stringify(encryptedMetadata)], { type: "application/json" });
        const encryptedFormData = new FormData();
        encryptedFormData.append("file", encryptedBlob);

        const encryptedUploadResponse = await fetch("/api/walrus/upload", {
          method: "POST",
          body: encryptedFormData,
        });

        if (!encryptedUploadResponse.ok) {
          throw new Error("Failed to upload encrypted metadata");
        }

        const encryptedResult = await encryptedUploadResponse.json();
        const encryptedMetadataBlobId = encryptedResult.cid;

        evidenceData = JSON.stringify({
          statement: formData.statement,
          marketType: "MEDIA_VERIFICATION",
          mediaType: mediaFile.type,
          mediaBlobId: mediaBlobId,
          encryptedMetadataBlobId: encryptedMetadataBlobId,
          mediaHash: mediaMetadata.hash.sha256,
          creator: account.address,
          timestamp: Date.now(),
        });
      } else {
        // Regular text market
        evidenceData = JSON.stringify({
          statement: formData.statement,
          evidence: formData.evidence,
          creator: account.address,
          timestamp: Date.now(),
          marketType: "LMSR",
        });
      }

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

      if (liquidityParamSUI < 0.001) {
        showToast(
          "Liquidity parameter must be at least 0.001 SUI",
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

      // Validate initial funding is sufficient
      const minFunding = calculateMinimumFunding();
      if (initialFundingAmount < minFunding) {
        showToast(
          `Insufficient funding. Minimum required: ${minFunding.toFixed(6)} SUI. Please increase initial funding.`,
          "error"
        );
        setIsSubmitting(false);
        return;
      }

      // Convert liquidity parameter from SUI to MIST
      const liquidityParam = Math.floor(liquidityParamSUI * 1_000_000_000);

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
        target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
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
            
            // Check if transaction actually succeeded
            if (!isTransactionSuccessful(result)) {
              const errorMessage = extractTransactionResultError(result) || "Transaction failed on-chain";
              console.error("Transaction failed on-chain:", errorMessage);
              showTransactionError(new Error(errorMessage), "Transaction Failed - Create LMSR Market");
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
            showTransactionError(error, "Transaction Failed - Create LMSR Market");
            setIsSubmitting(false);
            setUploadProgress(0);
            setCurrentStep("");
          },
        }
      );
    } catch (error: any) {
      console.error("Error in LMSR market creation flow:", error);
      showTransactionError(error, "Transaction Failed - Create LMSR Market");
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
          {/* Market Type Selection */}
          <Tabs value={marketType} onValueChange={(v) => setMarketType(v as "text" | "media")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="text">Text Claim</TabsTrigger>
              <TabsTrigger value="media">Media Verification</TabsTrigger>
            </TabsList>

            <TabsContent value="text" className="space-y-4 mt-4">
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

              <div className="space-y-2">
                <Label htmlFor="evidence">Rules</Label>
                <Textarea
                  id="evidence"
                  value={formData.evidence}
                  onChange={(e) =>
                    setFormData({ ...formData, evidence: e.target.value })
                  }
                  placeholder="Provide evidence or context for this claim..."
                  required
                  disabled={isSubmitting}
                  rows={4}
                />
              </div>
            </TabsContent>

            <TabsContent value="media" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="media-statement">Claim About Media</Label>
                <Input
                  id="media-statement"
                  type="text"
                  value={formData.statement}
                  onChange={(e) =>
                    setFormData({ ...formData, statement: e.target.value })
                  }
                  placeholder="e.g., This image is AI-generated"
                  required
                  disabled={isSubmitting}
                />
                <p className="text-xs text-muted-foreground">
                  What claim are you making about the authenticity of this media?
                </p>
              </div>

              <MediaUploadWithMetadata
                onMediaSelected={(file, metadata) => {
                  setMediaFile(file);
                  setMediaMetadata(metadata);
                }}
                acceptedTypes="image/*"
                maxSizeMB={10}
              />
            </TabsContent>
          </Tabs>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="liquidityParam">Liquidity Parameter (b) in SUI</Label>
              <Input
                id="liquidityParam"
                type="number"
                value={formData.liquidityParam}
                onChange={(e) =>
                  setFormData({ ...formData, liquidityParam: e.target.value })
                }
                placeholder="1"
                required
                disabled={isSubmitting}
                min="0.001"
                step="0.001"
              />
              <p className="text-xs text-muted-foreground">
                Min: 0.001 SUI. Max loss: ~{maxLoss} SUI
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
                step="0.001"
              />
              <p className="text-xs text-muted-foreground">
                Min required: {minRequiredFunding.toFixed(6)} SUI
              </p>
            </div>
          </div>

          {/* Funding Warning */}
          {currentFunding < minRequiredFunding && minRequiredFunding > 0 && (
            <Alert variant="default" className="border-yellow-500 bg-yellow-50">
              <AlertCircle className="h-4 w-4 text-yellow-600" />
              <AlertDescription className="text-sm text-yellow-800">
                <strong>Insufficient Funding:</strong> You need at least {minRequiredFunding.toFixed(6)} SUI for this market configuration. Please increase initial funding.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="closeTime">Close Date & Time (Trading Stops)</Label>
              <DatePicker
                id="closeTime"
                value={formData.closeTime}
                onChange={(value) =>
                  setFormData({ ...formData, closeTime: value })
                }
                placeholder="Select close date & time"
                required
                disabled={isSubmitting}
                showTimeSelect
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="resolveTime">
                Resolve Date & Time (Oracle Resolves)
              </Label>
              <DatePicker
                id="resolveTime"
                value={formData.resolveTime}
                onChange={(value) =>
                  setFormData({ ...formData, resolveTime: value })
                }
                placeholder="Select resolve date & time"
                required
                disabled={isSubmitting}
                showTimeSelect
              />
            </div>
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
