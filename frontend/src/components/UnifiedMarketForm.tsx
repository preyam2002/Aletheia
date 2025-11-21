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
import { Plus, X, AlertCircle, Lock, Shield } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MediaUploadWithMetadata } from "./MediaUploadWithMetadata";
import { type MediaMetadata, formatMetadataForDisplay } from "@/lib/mediaMetadata";
import { encryptEvidence } from "@/lib/seal";
import { suiClient } from "@/lib/suiClient";
import { useSuiClient } from "@mysten/dapp-kit";

export function UnifiedMarketForm() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { isAdmin } = useAdmin();
  const suiClientInstance = useSuiClient();

  const [marketType, setMarketType] = useState<"text" | "media">("text");
  const [isSealed, setIsSealed] = useState(false);
  const [formData, setFormData] = useState({
    statement: "",
    closeTime: "",
    resolveTime: "",
    evidence: "",
    liquidityParam: "1000",
    initialFunding: "700",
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

      const resolveDate = new Date(closeDate);
      resolveDate.setDate(resolveDate.getDate() + 7);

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

      // Convert dates to milliseconds
      const closeDate = new Date(formData.closeTime);
      const resolveDate = new Date(formData.resolveTime);

      if (isNaN(closeDate.getTime()) || isNaN(resolveDate.getTime())) {
        showToast("Invalid date selected. Please select valid dates", "error");
        setIsSubmitting(false);
        return;
      }

      closeDate.setHours(23, 59, 59, 999);
      const closeTime = closeDate.getTime();

      resolveDate.setHours(23, 59, 59, 999);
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
      const liquidityParam = parseInt(formData.liquidityParam, 10);
      const initialFundingAmount = parseFloat(formData.initialFunding);

      if (isNaN(liquidityParam) || liquidityParam <= 0) {
        showToast("Invalid liquidity parameter. Please enter a valid number", "error");
        setIsSubmitting(false);
        return;
      }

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

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      // Set gas budget
      tx.setGasBudget(20_000_000); // 0.02 SUI

      if (isMultiOutcome) {
        // Create multi-outcome market
        // Note: Requires AdminCap - will fail if user doesn't have it
        tx.moveCall({
          target: `${PACKAGE_ID}::multi_outcome_lmsr::create_market`,
          arguments: [
            tx.pure.string(formData.statement),
            tx.pure.vector('string', filledOutcomes),
            tx.pure.u64(closeTime),
            tx.pure.u64(resolveTime),
            tx.pure.string(walrusBlobId),
            tx.pure.u64(liquidityParam),
            tx.pure.string("general"),
            fundingCoin,
          ],
        });
      } else {
        // Create binary market
        if (isSealed) {
          // Create sealed binary market with SEAL encryption
          try {
            setCurrentStep("Fetching SEAL key servers...");
            const { getAllowlistedKeyServers, retrieveKeyServers } = await import('@mysten/seal');
            
            const network = process.env.NEXT_PUBLIC_SUI_NETWORK || 'testnet';
            const sealNetwork = network === 'mainnet' ? 'mainnet' : 'testnet';
            
            const keyServerObjectIds = getAllowlistedKeyServers(sealNetwork as any);
            const keyServers = await retrieveKeyServers({
              objectIds: keyServerObjectIds,
              client: suiClientInstance,
            });

            if (keyServers.length === 0) {
              throw new Error('No SEAL key servers available');
            }

            // Extract key server addresses and public keys
            const keyServerAddresses: string[] = [];
            const publicKeys: Uint8Array[] = [];
            const serversToUse = Math.min(3, keyServers.length);
            const threshold = Math.min(parseInt(formData.liquidityParam) > 0 ? 2 : 1, serversToUse);

            for (let i = 0; i < serversToUse; i++) {
              const objectIdBytes = keyServerObjectIds[i];
              const objectIdHex = Array.from(objectIdBytes)
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
              keyServerAddresses.push('0x' + objectIdHex);

              const server = keyServers[i];
              let publicKey: Uint8Array | undefined;
              
              if ('publicKey' in server && server.publicKey instanceof Uint8Array) {
                publicKey = server.publicKey;
              } else if ('public_key' in server && server.public_key instanceof Uint8Array) {
                publicKey = server.public_key;
              } else if ('key' in server && server.key instanceof Uint8Array) {
                publicKey = server.key;
              }

              if (!publicKey || publicKey.length !== 48) {
                throw new Error(`Failed to extract valid public key from key server at index ${i}`);
              }

              publicKeys.push(publicKey);
            }

            // Use sealed_lmsr package if available, otherwise fall back to main package
            const SEALED_PACKAGE_ID = process.env.NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID || PACKAGE_ID;
            
            tx.moveCall({
              target: `${SEALED_PACKAGE_ID}::sealed_lmsr::create_binary_sealed_market`,
              arguments: [
                tx.pure.string(formData.statement),
                tx.pure.u64(closeTime),
                tx.pure.u64(resolveTime),
                tx.pure.string(walrusBlobId),
                tx.pure.u64(liquidityParam),
                fundingCoin,
                tx.pure.vector('address', keyServerAddresses),
                tx.pure.vector('vector<u8>', publicKeys.map(pk => Array.from(pk))),
                tx.pure.u8(threshold),
              ],
            });
          } catch (error: any) {
            console.error('Error setting up sealed market:', error);
            showToast(`Failed to create sealed market: ${error.message || 'Unknown error'}`, "error");
            setIsSubmitting(false);
            return;
          }
        } else {
          // Regular binary market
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
        }
      }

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
            setFormData({
              statement: "",
              closeTime: "",
              resolveTime: "",
              evidence: "",
              liquidityParam: "1000",
              initialFunding: "700",
            });
            setOutcomes([]);
            setMediaFile(null);
            setMediaMetadata(null);
            setIsSealed(false);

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

  // Calculate max loss based on liquidity parameter
  const maxLoss = (parseInt(formData.liquidityParam) * 0.693).toFixed(0);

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
                <Label htmlFor="evidence">Evidence / Context</Label>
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
                min="0"
                step="0.001"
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
              <Label htmlFor="closeTime">Close Date (Trading Stops)</Label>
              <DatePicker
                id="closeTime"
                value={formData.closeTime}
                onChange={(value) =>
                  setFormData({ ...formData, closeTime: value })
                }
                placeholder="Select close date"
                required
                disabled={isSubmitting || !isAdmin}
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
                disabled={isSubmitting || !isAdmin}
              />
            </div>
          </div>

          {/* Sealed Market Option (only for binary markets) */}
          {isBinary && (
            <div className="flex items-center space-x-2 p-4 border rounded-lg">
              <Checkbox
                id="sealed"
                checked={isSealed}
                onCheckedChange={(checked) => setIsSealed(checked as boolean)}
                disabled={isSubmitting || !isAdmin}
              />
              <div className="flex-1">
                <label
                  htmlFor="sealed"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2"
                >
                  <Lock className="h-4 w-4" />
                  Create as Sealed Market (Private Trading)
                  <Badge variant="secondary" className="text-[10px]">Coming Soon</Badge>
                </label>
                <p className="text-xs text-muted-foreground mt-1">
                  Encrypt trade details on-chain for privacy using SEAL
                </p>
              </div>
            </div>
          )}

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
              {isSealed && <li>• Private trading with SEAL encryption</li>}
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
