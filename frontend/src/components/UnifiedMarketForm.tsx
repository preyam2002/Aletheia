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
import { useAdmin } from "@/contexts/AdminContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Plus, X, AlertCircle, Shield } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MediaUploadWithMetadata } from "./MediaUploadWithMetadata";
import { type MediaMetadata, formatMetadataForDisplay } from "@/lib/mediaMetadata";
import { encryptEvidence } from "@/lib/seal";
import { suiClient } from "@/lib/suiClient";
import { useSuiClient } from "@mysten/dapp-kit";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function UnifiedMarketForm() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { isAdmin } = useAdmin();
  const suiClientInstance = useSuiClient();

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
      category: "other", // Default category
      closeTime: dates.closeTime,
      resolveTime: dates.resolveTime,
      evidence: "",
      liquidityParam: "1", // Default b=1
      initialFunding: "1", // Default sui=1
    };
  });

  // Outcomes for multi-outcome markets (empty for binary YES/NO)
  const [outcomes, setOutcomes] = useState<string[]>([]);

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaMetadata, setMediaMetadata] = useState<MediaMetadata | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>("");

  // Determine if this will be a multi-outcome market
  const filledOutcomes = outcomes.filter(o => o.trim().length > 0);
  const isMultiOutcome = filledOutcomes.length >= 2;
  const isBinary = !isMultiOutcome;

  // Load data from AI suggestion query parameters
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const statement = params.get('statement');
    const description = params.get('description');
    const duration = params.get('duration');

    if (statement) {
      const durationDays = duration ? parseInt(duration) : 30;
      const closeDate = new Date();
      closeDate.setDate(closeDate.getDate() + durationDays);
      closeDate.setHours(23, 59, 0, 0); // Default to end of day

      const resolveDate = new Date(closeDate);
      resolveDate.setDate(resolveDate.getDate() + 7);
      resolveDate.setHours(23, 59, 0, 0); // Default to end of day

      setFormData(prev => ({
        ...prev,
        statement: statement,
        evidence: description || "",
        closeTime: closeDate.toISOString(),
        resolveTime: resolveDate.toISOString(),
      }));

      showToast("Form pre-filled from AI suggestion", "success");
    }
  }, [showToast]);

  const addOutcome = () => {
    if (outcomes.length < 10) {
      setOutcomes([...outcomes, ""]);
    }
  };

  const removeOutcome = (index: number) => {
    setOutcomes(outcomes.filter((_, i) => i !== index));
  };

  const updateOutcome = (index: number, value: string) => {
    const newOutcomes = [...outcomes];
    newOutcomes[index] = value;
    setOutcomes(newOutcomes);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    // Validate multi-outcome markets need at least 2 outcomes
    if (outcomes.length > 0 && filledOutcomes.length < 2) {
      showToast("Multi-outcome markets need at least 2 outcome options", "error");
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

      // Convert datetime strings to milliseconds
      const closeDate = new Date(formData.closeTime);
      const resolveDate = new Date(formData.resolveTime);

      if (isNaN(closeDate.getTime()) || isNaN(resolveDate.getTime())) {
        showToast("Invalid date/time selected. Please select valid dates and times", "error");
        setIsSubmitting(false);
        return;
      }

      // Use the selected datetime directly (no need to override hours)
      const closeTime = closeDate.getTime();
      const resolveTime = resolveDate.getTime();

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
          category: formData.category,
          marketType: isMultiOutcome ? "MULTI_OUTCOME_MEDIA" : "MEDIA_VERIFICATION",
          mediaType: mediaFile.type,
          mediaBlobId: mediaBlobId,
          encryptedMetadataBlobId: encryptedMetadataBlobId,
          mediaHash: mediaMetadata.hash.sha256,
          outcomes: isMultiOutcome ? filledOutcomes : undefined,
          creator: account.address,
          timestamp: Date.now(),
        });
      } else {
        // Regular text market
        evidenceData = JSON.stringify({
          statement: formData.statement,
          category: formData.category,
          evidence: formData.evidence,
          outcomes: isMultiOutcome ? filledOutcomes : undefined,
          creator: account.address,
          timestamp: Date.now(),
          marketType: isMultiOutcome ? "MULTI_OUTCOME" : "LMSR",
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

      setCurrentStep(`Building ${isMultiOutcome ? 'multi-outcome' : 'binary'} LMSR transaction...`);
      setUploadProgress(70);
      const tx = new Transaction();

      // Split SUI for initial funding
      const liquidityParamInput = parseFloat(formData.liquidityParam);
      const initialFundingAmount = parseFloat(formData.initialFunding);

      const MIN_LIQUIDITY_INPUT = 0.001; // 0.001 SUI minimum
      const MAX_LIQUIDITY_INPUT = 10_000; // 10,000 SUI maximum

      if (isNaN(liquidityParamInput) || liquidityParamInput <= 0) {
        showToast("Invalid liquidity parameter. Please enter a valid number", "error");
        setIsSubmitting(false);
        return;
      }

      if (liquidityParamInput < MIN_LIQUIDITY_INPUT) {
        showToast(`Liquidity parameter must be at least ${MIN_LIQUIDITY_INPUT}`, "error");
        setIsSubmitting(false);
        return;
      }

      if (liquidityParamInput > MAX_LIQUIDITY_INPUT) {
        showToast(`Liquidity parameter cannot exceed ${MAX_LIQUIDITY_INPUT}`, "error");
        setIsSubmitting(false);
        return;
      }

      // Convert to MIST (multiply by 1,000,000,000)
      const liquidityParam = Math.floor(liquidityParamInput * 1_000_000_000);

      if (isNaN(initialFundingAmount) || initialFundingAmount <= 0) {
        showToast("Invalid initial funding amount. Please enter a valid number", "error");
        setIsSubmitting(false);
        return;
      }

      const fundingSUI = Math.floor(initialFundingAmount * 1_000_000_000);

      if (isNaN(fundingSUI) || fundingSUI <= 0) {
        showToast("Invalid funding amount calculation. Please check your input", "error");
        setIsSubmitting(false);
        return;
      }

      // Validate minimum funding based on outcome count and liquidity parameter
      if (isMultiOutcome) {
        const outcomeCount = filledOutcomes.length;
        const lnValues: { [key: number]: number } = {
          2: 0.693,
          3: 1.099,
          4: 1.386,
          5: 1.609,
          6: 1.792,
          7: 1.946,
          8: 2.079,
          9: 2.197,
          10: 2.303,
        };
        const lnN = lnValues[outcomeCount] || 0;
        const minCostMist = Math.ceil(liquidityParam * lnN);
        const minCostSUI = minCostMist / 1_000_000_000;

        if (initialFundingAmount < minCostSUI) {
          showToast(
            `Insufficient funding for ${outcomeCount} outcomes. Minimum required: ${minCostSUI.toFixed(6)} SUI (current: ${initialFundingAmount.toFixed(6)} SUI)`,
            "error"
          );
          setIsSubmitting(false);
          return;
        }
      }

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      // Set gas budget
      tx.setGasBudget(20_000_000); // 0.02 SUI

      // Create market using unified function
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_market`,
        arguments: [
          tx.pure.string(formData.statement),
          tx.pure.vector('string', isMultiOutcome ? filledOutcomes : ["YES", "NO"]),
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
            console.log("Market created:", result);
            setCurrentStep("Finalizing...");
            setUploadProgress(100);
            showToast(`${isMultiOutcome ? 'Multi-outcome' : 'Binary'} market created successfully!`, "success");

            // Reset form
            const resetDates = getDefaultDates();
            setFormData({
              statement: "",
              category: "other",
              closeTime: resetDates.closeTime,
              resolveTime: resetDates.resolveTime,
              evidence: "",
              liquidityParam: "1",
              initialFunding: "1",
            });
            setOutcomes([]);
            setMediaFile(null);
            setMediaMetadata(null);

            setTimeout(() => {
              setIsSubmitting(false);
              setUploadProgress(0);
              setCurrentStep("");
            }, 1000);
          },
          onError: (error) => {
            console.error("Error creating market:", error);
            showToast("Error creating market: " + error.message, "error");
            setIsSubmitting(false);
            setUploadProgress(0);
            setCurrentStep("");
          },
        }
      );
    } catch (error: any) {
      console.error("Error in market creation flow:", error);
      showToast("Failed to create market: " + error.message, "error");
      setIsSubmitting(false);
      setUploadProgress(0);
      setCurrentStep("");
    }
  };

  // Calculate max loss based on liquidity parameter and outcome count
  const calculateMaxLoss = () => {
    const b = parseInt(formData.liquidityParam);
    const lnValues: { [key: number]: number } = {
      2: 0.693,
      3: 1.099,
      4: 1.386,
      5: 1.609,
      6: 1.792,
      7: 1.946,
      8: 2.079,
      9: 2.197,
      10: 2.303,
    };
    const outcomeCount = isMultiOutcome ? filledOutcomes.length : 2;
    const lnN = lnValues[outcomeCount] || 0.693;
    return (b * lnN).toFixed(0);
  };
  const maxLoss = calculateMaxLoss();

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle>
          Create New Market
          {isMultiOutcome && <Badge variant="secondary" className="ml-2">Multi-Outcome</Badge>}
          {isBinary && <Badge variant="secondary" className="ml-2">Binary (YES/NO)</Badge>}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {isMultiOutcome
            ? `Create a market with ${filledOutcomes.length} possible outcomes`
            : "Create a binary YES/NO prediction market"}
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Admin Only Warning */}
          {!isAdmin && (
            <Alert variant="destructive">
              <Shield className="h-4 w-4" />
              <AlertDescription>
                <strong>Admin Access Required:</strong> Only administrators can create markets.
                Please contact an administrator if you need access.
              </AlertDescription>
            </Alert>
          )}

          {/* Admin Success Indicator */}
          {isAdmin && (
            <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
              <Shield className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800 dark:text-green-200">
                <strong>Admin Access:</strong> You have permission to create markets.
              </AlertDescription>
            </Alert>
          )}

          {/* Market Type Selection (Text vs Media) */}
          <Tabs value={marketType} onValueChange={(v) => setMarketType(v as "text" | "media")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="text" disabled={!isAdmin}>Text Claim</TabsTrigger>
              <TabsTrigger value="media" disabled={!isAdmin}>Media Verification</TabsTrigger>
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
                  disabled={isSubmitting || !isAdmin}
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
                  disabled={isSubmitting || !isAdmin}
                  rows={4}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select
                  value={formData.category}
                  onValueChange={(value) =>
                    setFormData({ ...formData, category: value })
                  }
                  disabled={isSubmitting || !isAdmin}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {MARKET_CATEGORIES.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                  disabled={isSubmitting || !isAdmin}
                />
                <p className="text-xs text-muted-foreground">
                  What claim are you making about the authenticity of this media?
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="media-category">Category</Label>
                <Select
                  value={formData.category}
                  onValueChange={(value) =>
                    setFormData({ ...formData, category: value })
                  }
                  disabled={isSubmitting || !isAdmin}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {MARKET_CATEGORIES.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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

          {/* Custom Outcomes (optional - for multi-outcome markets) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>
                Custom Outcomes (Optional)
                {filledOutcomes.length > 0 && ` (${filledOutcomes.length}/10)`}
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addOutcome}
                disabled={outcomes.length >= 10 || isSubmitting || !isAdmin}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Outcome
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              Leave empty for standard YES/NO market. Add 2+ custom outcomes for a multi-outcome market.
            </p>

            {outcomes.map((outcome, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={outcome}
                  onChange={(e) => updateOutcome(index, e.target.value)}
                  placeholder={`Outcome ${index + 1}`}
                  disabled={isSubmitting || !isAdmin}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeOutcome(index)}
                  disabled={isSubmitting || !isAdmin}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}

            {outcomes.length > 0 && filledOutcomes.length < 2 && (
              <Alert variant="default">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  At least 2 outcomes are required for multi-outcome markets
                </AlertDescription>
              </Alert>
            )}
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
                disabled={isSubmitting || !isAdmin}
                min="1"
                step="1"
              />
              <p className="text-xs text-muted-foreground">
                Min: 1 | Max: 10,000,000 (automatically converted to MIST)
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
                disabled={isSubmitting || !isAdmin}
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
              <Label htmlFor="closeTime">Close Date & Time (Trading Stops)</Label>
              <DatePicker
                id="closeTime"
                value={formData.closeTime}
                onChange={(value) =>
                  setFormData({ ...formData, closeTime: value })
                }
                placeholder="Select close date and time"
                required
                disabled={isSubmitting || !isAdmin}
                showTimeSelect={true}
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
                placeholder="Select resolve date and time"
                required
                disabled={isSubmitting || !isAdmin}
                showTimeSelect={true}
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
            <p className="font-semibold mb-2">Market Summary:</p>
            <ul className="space-y-1 text-muted-foreground">
              <li>• Type: {isMultiOutcome ? `Multi-outcome (${filledOutcomes.length} outcomes)` : 'Binary (YES/NO)'}</li>
              <li>• Liquidity: {formData.liquidityParam} (b parameter)</li>
              <li>• Max Loss: ~{maxLoss} SUI</li>
              <li>• Initial Funding: {formData.initialFunding} SUI</li>
              {isBinary && <li>• Automatic price balancing (YES + NO = 100%)</li>}
            </ul>
          </div>

          <Button
            type="submit"
            disabled={!account || !isAdmin || isSubmitting || (outcomes.length > 0 && filledOutcomes.length < 2)}
            className="w-full"
            size="lg"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <Spinner size="sm" />
                {currentStep || "Processing..."}
              </span>
            ) : !account ? (
              "Connect Wallet to Create"
            ) : !isAdmin ? (
              <span className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                Admin Access Required
              </span>
            ) : (
              `Create ${isMultiOutcome ? 'Multi-Outcome' : 'Binary'} Market`
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
