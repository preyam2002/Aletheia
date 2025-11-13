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
import { useLMSRMarkets } from "@/hooks/useLMSRMarkets";
import { extractTransactionError } from "@/lib/utils";
import {
  validateMarketStatement,
  validateEvidence,
  validateResolveDate,
  validateLiquidityParam,
  validateInitialFunding,
} from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, FormSection, FormActions } from "@/components/ui/form-field";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { PrivacyMode, PRIVACY_PRESETS, getPrivacyBadge } from "@/lib/privacy";
import { Shield, Lock, Eye, Server } from "lucide-react";

export function LMSRCreateMarketForm() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { markets } = useLMSRMarkets();

  const [formData, setFormData] = useState({
    statement: "",
    resolveTime: "",
    evidence: "",
    liquidityParam: "1000", // Default b=1000
    initialFunding: "1", // Default 1 SUI for b=1000
    category: "other", // Default category
    privacyMode: PrivacyMode.PUBLIC, // Default privacy mode
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>("");
  const [validationErrors, setValidationErrors] = useState<{
    statement?: string;
    evidence?: string;
    resolveTime?: string;
    liquidityParam?: string;
    initialFunding?: string;
  }>({});
  const [touched, setTouched] = useState<{
    statement?: boolean;
    evidence?: boolean;
    resolveTime?: boolean;
    liquidityParam?: boolean;
    initialFunding?: boolean;
  }>({});

  // Real-time validation
  useEffect(() => {
    const errors: typeof validationErrors = {};

    if (touched.statement) {
      const result = validateMarketStatement(formData.statement);
      if (!result.valid) errors.statement = result.error;
    }

    if (touched.evidence) {
      const result = validateEvidence(formData.evidence);
      if (!result.valid) errors.evidence = result.error;
    }

    if (touched.resolveTime && formData.resolveTime) {
      const result = validateResolveDate(formData.resolveTime);
      if (!result.valid) errors.resolveTime = result.error;
    }

    if (touched.liquidityParam) {
      const result = validateLiquidityParam(formData.liquidityParam);
      if (!result.valid) errors.liquidityParam = result.error;
    }

    if (touched.initialFunding) {
      const result = validateInitialFunding(formData.initialFunding, formData.liquidityParam);
      if (!result.valid) errors.initialFunding = result.error;
    }

    setValidationErrors(errors);
  }, [formData, touched]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    // Mark all fields as touched to show validation errors
    setTouched({
      statement: true,
      evidence: true,
      resolveTime: true,
      liquidityParam: true,
      initialFunding: true,
    });

    // Check for validation errors
    if (Object.keys(validationErrors).length > 0) {
      showToast("Please fix all validation errors before submitting", "error");
      return;
    }

    // Validate all fields before submission
    const statementResult = validateMarketStatement(formData.statement);
    const evidenceResult = validateEvidence(formData.evidence);
    const resolveDateResult = validateResolveDate(formData.resolveTime);
    const liquidityResult = validateLiquidityParam(formData.liquidityParam);
    const fundingResult = validateInitialFunding(formData.initialFunding, formData.liquidityParam);

    if (
      !statementResult.valid ||
      !evidenceResult.valid ||
      !resolveDateResult.valid ||
      !liquidityResult.valid ||
      !fundingResult.valid
    ) {
      showToast("Please fix all validation errors before submitting", "error");
      return;
    }

    // Check for similar existing markets (optional warning)
    // Convert dates to milliseconds for comparison
    const resolveDate = new Date(formData.resolveTime);
    resolveDate.setHours(23, 59, 59, 999);
    const resolveTimeMs = resolveDate.getTime();

    const existingSimilarMarket = markets.find(
      (m) =>
        m.statement.toLowerCase().trim() ===
          formData.statement.toLowerCase().trim() &&
        !m.isResolved &&
        Math.abs(m.resolveTime - resolveTimeMs) < 24 * 60 * 60 * 1000 // Within 24 hours
    );

    if (existingSimilarMarket) {
      const proceed = confirm(
        `A similar market already exists: "${existingSimilarMarket.statement}".\n\n` +
          `Resolve date: ${new Date(
            existingSimilarMarket.resolveTime
          ).toLocaleDateString()}\n\n` +
          `Do you want to create this market anyway?`
      );
      if (!proceed) return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setCurrentStep("Preparing data...");

    try {
      // Convert dates to milliseconds
      const resolveDate = new Date(formData.resolveTime);
      resolveDate.setHours(23, 59, 59, 999);
      const resolveTime = resolveDate.getTime();

      // Set closeTime to be the same as resolveTime (no separate close date)
      const closeTime = resolveTime;

      // Prepare evidence data
      setCurrentStep("Preparing evidence...");
      setUploadProgress(10);
      const privacyConfig = PRIVACY_PRESETS[formData.privacyMode] || PRIVACY_PRESETS.public;

      const evidenceData = JSON.stringify({
        statement: formData.statement,
        evidence: formData.evidence,
        creator: account.address,
        timestamp: Date.now(),
        marketType: "LMSR",
        category: formData.category,
        privacyMode: formData.privacyMode,
        sealEnabled: privacyConfig.sealEnabled,
        nautilusEnabled: privacyConfig.nautilusEnabled,
        anonymizeTraders: privacyConfig.anonymizeTraders,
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
      const liquidityParam = parseInt(formData.liquidityParam);
      const initialFundingAmount = parseFloat(formData.initialFunding);
      const fundingSUI = Math.floor(initialFundingAmount * 1_000_000_000);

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
              resolveTime: "",
              evidence: "",
              liquidityParam: "1000",
              initialFunding: "1",
              category: "other",
              privacyMode: PrivacyMode.PUBLIC,
            });
            setTouched({});
            setValidationErrors({});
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
        <form onSubmit={handleSubmit} className="space-y-6">
          <FormSection
            title="Market Details"
            description="Define the prediction statement and basic information"
          >
            <FormField
              label="Market Statement"
              error={touched.statement ? validationErrors.statement : undefined}
              success={touched.statement && !validationErrors.statement && formData.statement.length > 0}
              hint="Must be a clear yes/no question ending with '?'"
              required
            >
              <Input
                id="statement"
                type="text"
                value={formData.statement}
                onChange={(e) => {
                  setFormData({ ...formData, statement: e.target.value });
                  setTouched({ ...touched, statement: true });
                }}
                onBlur={() => setTouched({ ...touched, statement: true })}
                placeholder="e.g., Will Bitcoin reach $100k by end of 2025?"
                disabled={isSubmitting}
              />
            </FormField>

            <FormField
              label="Category"
              hint="Choose the category that best describes your market"
            >
              <Select
                value={formData.category}
                onValueChange={(value) =>
                  setFormData({ ...formData, category: value })
                }
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {MARKET_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <SelectItem key={cat.id} value={cat.id}>
                        <div className="flex items-center gap-2">
                          <Icon className={`h-4 w-4 ${cat.color}`} />
                          <span>{cat.label}</span>
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="Evidence"
              error={touched.evidence ? validationErrors.evidence : undefined}
              success={touched.evidence && !validationErrors.evidence && formData.evidence.length > 0}
              hint="Provide context and sources that support this prediction"
              required
            >
              <Textarea
                id="evidence"
                value={formData.evidence}
                onChange={(e) => {
                  setFormData({ ...formData, evidence: e.target.value });
                  setTouched({ ...touched, evidence: true });
                }}
                onBlur={() => setTouched({ ...touched, evidence: true })}
                placeholder="Provide evidence or context for this claim..."
                className="min-h-[100px]"
                disabled={isSubmitting}
              />
            </FormField>

            <FormField
              label="Resolve Date"
              error={touched.resolveTime ? validationErrors.resolveTime : undefined}
              success={touched.resolveTime && !validationErrors.resolveTime && formData.resolveTime.length > 0}
              hint="When the oracle should resolve this market (24 hours - 1 year from now)"
              required
            >
              <DatePicker
                id="resolveTime"
                value={formData.resolveTime}
                onChange={(value) => {
                  setFormData({ ...formData, resolveTime: value });
                  setTouched({ ...touched, resolveTime: true });
                }}
                placeholder="Select resolve date"
                disabled={isSubmitting}
              />
            </FormField>
          </FormSection>

          <FormSection
            title="Privacy Settings"
            description="Choose how market data is stored and protected"
          >
            <FormField
              label="Privacy Mode"
              hint="Select the level of privacy for this market"
            >
              <Select
                value={formData.privacyMode}
                onValueChange={(value) =>
                  setFormData({ ...formData, privacyMode: value as PrivacyMode })
                }
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select privacy mode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PrivacyMode.PUBLIC}>
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4 text-gray-400" />
                      <div className="flex flex-col">
                        <span>Public</span>
                        <span className="text-xs text-muted-foreground">All data visible</span>
                      </div>
                    </div>
                  </SelectItem>
                  <SelectItem value={PrivacyMode.ANONYMOUS}>
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-blue-400" />
                      <div className="flex flex-col">
                        <span>Anonymous</span>
                        <span className="text-xs text-muted-foreground">Hide trader identities</span>
                      </div>
                    </div>
                  </SelectItem>
                  <SelectItem value={PrivacyMode.PRIVATE}>
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-purple-400" />
                      <div className="flex flex-col">
                        <span>Private (SEAL)</span>
                        <span className="text-xs text-muted-foreground">Encrypted until resolution</span>
                      </div>
                    </div>
                  </SelectItem>
                  <SelectItem value={PrivacyMode.TEE_COMPUTE}>
                    <div className="flex items-center gap-2">
                      <Server className="h-4 w-4 text-indigo-400" />
                      <div className="flex flex-col">
                        <span>TEE (Nautilus)</span>
                        <span className="text-xs text-muted-foreground">Secure computation in TEE</span>
                      </div>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            {formData.privacyMode !== PrivacyMode.PUBLIC && (
              <div className="text-xs text-muted-foreground p-3 bg-muted/30 rounded-lg border border-border/50">
                {getPrivacyBadge(formData.privacyMode as PrivacyMode).description}
                {PRIVACY_PRESETS[formData.privacyMode]?.sealEnabled && (
                  <span className="block mt-1">• Uses SEAL for encryption</span>
                )}
                {PRIVACY_PRESETS[formData.privacyMode]?.nautilusEnabled && (
                  <span className="block mt-1">• Uses Nautilus TEE for secure computation</span>
                )}
              </div>
            )}
          </FormSection>

          <FormSection
            title="Market Parameters"
            description="Configure liquidity and funding for your market"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                label="Liquidity Parameter (b)"
                error={touched.liquidityParam ? validationErrors.liquidityParam : undefined}
                success={touched.liquidityParam && !validationErrors.liquidityParam}
                hint="Higher value = more liquidity, more subsidy needed (100-100,000 recommended)"
                required
              >
                <Input
                  id="liquidityParam"
                  type="number"
                  value={formData.liquidityParam}
                  onChange={(e) => {
                    setFormData({ ...formData, liquidityParam: e.target.value });
                    setTouched({ ...touched, liquidityParam: true });
                  }}
                  onBlur={() => setTouched({ ...touched, liquidityParam: true })}
                  placeholder="1000"
                  disabled={isSubmitting}
                />
              </FormField>

              <FormField
                label="Initial Funding (SUI)"
                error={touched.initialFunding ? validationErrors.initialFunding : undefined}
                success={touched.initialFunding && !validationErrors.initialFunding}
                hint={`Max loss: ~${maxLoss} SUI (0.001 - 1000 SUI range)`}
                required
              >
                <Input
                  id="initialFunding"
                  type="number"
                  value={formData.initialFunding}
                  onChange={(e) => {
                    setFormData({ ...formData, initialFunding: e.target.value });
                    setTouched({ ...touched, initialFunding: true });
                  }}
                  onBlur={() => setTouched({ ...touched, initialFunding: true })}
                  placeholder="1"
                  disabled={isSubmitting}
                  min="0.001"
                  max="1000"
                  step="0.001"
                />
              </FormField>
            </div>
          </FormSection>

          {isSubmitting && (
            <div className="space-y-2 mb-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{currentStep}</span>
                <span className="text-muted-foreground">{uploadProgress}%</span>
              </div>
              <Progress value={uploadProgress} className="h-2" />
            </div>
          )}

          <div className="p-4 bg-muted/50 rounded-lg border border-border/50 text-sm">
            <p className="font-semibold mb-2 text-foreground">LMSR Market Summary:</p>
            <ul className="space-y-1 text-muted-foreground">
              <li>• Liquidity: {formData.liquidityParam} (b parameter)</li>
              <li>• Max Loss: ~{maxLoss} SUI</li>
              <li>• Initial Funding: {formData.initialFunding} SUI</li>
              <li>• Automatic price balancing (YES + NO = 100%)</li>
              <li>• Bounded, predictable losses</li>
            </ul>
          </div>

          <FormActions>
            <Button
              type="submit"
              disabled={!account || isSubmitting || Object.keys(validationErrors).length > 0}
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
          </FormActions>
        </form>
      </CardContent>
    </Card>
  );
}
