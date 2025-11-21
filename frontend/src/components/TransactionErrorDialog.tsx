"use client";

import { AlertCircle, Copy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useState } from "react";
import { extractTransactionError, extractDetailedError } from "@/lib/utils";

interface TransactionErrorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  error: unknown;
  title?: string;
}

export function TransactionErrorDialog({
  open,
  onOpenChange,
  error,
  title = "Transaction Failed",
}: TransactionErrorDialogProps) {
  const [copied, setCopied] = useState(false);
  const userFriendlyMessage = extractTransactionError(error);
  const detailedError = extractDetailedError(error);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(detailedError);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-destructive" />
            {title}
          </DialogTitle>
          <DialogDescription>
            The transaction could not be completed. See details below.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* User-friendly error message */}
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="font-medium">
              {userFriendlyMessage}
            </AlertDescription>
          </Alert>

          {/* Detailed error information */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">Error Details</label>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                className="h-7 gap-1"
              >
                <Copy className="h-3 w-3" />
                {copied ? "Copied!" : "Copy"}
              </Button>
            </div>
            <div className="relative">
              <pre className="text-xs bg-muted p-3 rounded-md border overflow-auto max-h-[300px] font-mono whitespace-pre-wrap break-words">
                {detailedError}
              </pre>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

