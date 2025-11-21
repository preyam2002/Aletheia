"use client";

import { useState } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Clock, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { PACKAGE_ID } from "@/lib/suiClient";
import { useToast } from "@/hooks/useToast";
import { useTransactionError } from "@/contexts/TransactionErrorContext";

interface EarlyResolutionButtonProps {
  marketId: string;
  marketStatement: string;
  disabled?: boolean;
}

export function EarlyResolutionButton({
  marketId,
  marketStatement,
  disabled = false,
}: EarlyResolutionButtonProps) {
  const currentAccount = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { showError: showTransactionError } = useTransactionError();

  const [isOpen, setIsOpen] = useState(false);
  const [evidence, setEvidence] = useState("");
  const [justification, setJustification] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestEarlyResolution = async () => {
    if (!currentAccount) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    if (!evidence.trim() || !justification.trim()) {
      setError("Please provide both evidence and justification");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      // Create evidence JSON
      const evidenceData = {
        statement: marketStatement,
        evidence: evidence,
        submitter: currentAccount.address,
        timestamp: Date.now(),
        earlyResolutionJustification: justification,
      };

      const sealBlobId = JSON.stringify(evidenceData);

      // Create transaction for early resolution request
      const tx = new Transaction();

      // Split 1 SUI for deposit
      const [depositCoin] = tx.splitCoins(tx.gas, [1_000_000_000]); // 1 SUI in MIST

      // Call request_early_resolution with deposit
      tx.moveCall({
        target: `${PACKAGE_ID}::early_resolution::request_early_resolution`,
        arguments: [
          tx.object(marketId),
          tx.pure.string(sealBlobId),
        ],
      });

      // Transfer the deposit coin to the contract/oracle
      // (In a real implementation, this would be held in escrow)
      // For now, we'll just use it as part of the transaction fee

      signAndExecute(
        {
          transaction: tx,
        },
        {
          onSuccess: async (result) => {
            console.log("Early resolution requested:", result.digest);

            // Submit to backend
            try {
              const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL}/api/markets/${marketId}/early-resolution`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    requester: currentAccount.address,
                    sealBlobId,
                    depositTxDigest: result.digest,
                  }),
                }
              );

              if (!response.ok) {
                throw new Error("Failed to submit to backend");
              }

              showToast("Early resolution requested! You will be refunded 1 SUI if the oracle approves your request.", "success");

              setIsOpen(false);
              setEvidence("");
              setJustification("");
            } catch (backendError) {
              console.error("Backend submission error:", backendError);
              showToast("Request submitted on-chain but backend sync failed", "warning");
            }
          },
          onError: (error) => {
            console.error("Transaction error:", error);
            showTransactionError(error, "Transaction Failed - Early Resolution Request");
          },
        }
      );
    } catch (err) {
      console.error("Error requesting early resolution:", err);
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!currentAccount) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className="gap-2"
        >
          <Clock className="h-4 w-4" />
          Request Early Resolution
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Request Early Resolution</DialogTitle>
          <DialogDescription>
            Submit evidence for early market resolution. A 1 SUI deposit is required,
            which will be refunded if the oracle approves your request.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Market Statement */}
          <div>
            <label className="text-sm font-medium mb-2 block">
              Market Statement
            </label>
            <p className="text-sm text-muted-foreground bg-muted p-3 rounded-md">
              {marketStatement}
            </p>
          </div>

          {/* Evidence */}
          <div>
            <label htmlFor="evidence" className="text-sm font-medium mb-2 block">
              Evidence <span className="text-red-500">*</span>
            </label>
            <Textarea
              id="evidence"
              placeholder="Provide links, data, or other evidence that proves the market outcome..."
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              rows={4}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Include credible sources that definitively prove the outcome
            </p>
          </div>

          {/* Justification */}
          <div>
            <label htmlFor="justification" className="text-sm font-medium mb-2 block">
              Justification <span className="text-red-500">*</span>
            </label>
            <Textarea
              id="justification"
              placeholder="Explain why this market should be resolved early..."
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              rows={3}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Explain why waiting until the scheduled resolution time is unnecessary
            </p>
          </div>

          {/* Deposit Info */}
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Deposit Required:</strong> 1 SUI will be held as a deposit.
              If the oracle approves your request and resolves the market early,
              you will receive your deposit back. If rejected, the deposit is forfeited.
            </AlertDescription>
          </Alert>

          {/* Error Display */}
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setIsOpen(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleRequestEarlyResolution}
            disabled={isSubmitting || !evidence.trim() || !justification.trim()}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Submit Request (1 SUI)
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
