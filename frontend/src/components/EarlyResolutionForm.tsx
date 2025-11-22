'use client';

import { useState } from 'react';
import { useCurrentAccount, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { PACKAGE_ID } from '@/lib/suiClient';
import { useToast } from '@/hooks/useToast';
import { extractTransactionError } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';

interface EarlyResolutionFormProps {
  marketId: string;
  marketStatement: string;
  oraclePublicKey: string; // Oracle's public key for SEAL encryption (not used for now)
}

export function EarlyResolutionForm({
  marketId,
  marketStatement,
  oraclePublicKey,
}: EarlyResolutionFormProps) {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [evidence, setEvidence] = useState('');
  const [justification, setJustification] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account) {
      showToast('Please connect your wallet', 'error');
      return;
    }

    if (!evidence || !justification) {
      showToast('Please provide evidence and justification', 'error');
      return;
    }

    setIsSubmitting(true);
    setProgress(0);
    setCurrentStep('Preparing evidence...');

    try {
      // Prepare evidence data (without SEAL encryption)
      setProgress(30);
      const evidenceData = {
        statement: marketStatement,
        evidence,
        earlyResolutionJustification: justification,
        submitter: account.address,
        timestamp: Date.now(),
      };

      // Pass evidence as plain text (SEAL/Walrus skipped for now)
      // The contract expects a string, so we'll pass the JSON-encoded evidence
      const evidenceBlobId = JSON.stringify(evidenceData);

      console.log('✅ Evidence prepared (SEAL/Walrus skipped)');

      // Submit early resolution request
      setCurrentStep('Submitting resolution request...');
      setProgress(80);

      const tx = new Transaction();

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

      tx.moveCall({
        target: `${PACKAGE_ID}::early_resolution::request_early_resolution`,
        arguments: [
          tx.object(marketId),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.string(evidenceBlobId),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            setProgress(100);
            showToast(
              'Early resolution requested! Oracle will analyze the evidence.',
              'success'
            );
            setEvidence('');
            setJustification('');
            setTimeout(() => {
              setIsSubmitting(false);
              setProgress(0);
              setCurrentStep('');
            }, 1000);
          },
          onError: (error) => {
            console.error('Error submitting early resolution:', error);
            const errorMessage = extractTransactionError(error);
            showToast(errorMessage, 'error');
            setIsSubmitting(false);
            setProgress(0);
            setCurrentStep('');
          },
        }
      );
    } catch (error: any) {
      console.error('Error in early resolution flow:', error);
      const errorMessage = extractTransactionError(error);
      showToast(errorMessage, 'error');
      setIsSubmitting(false);
      setProgress(0);
      setCurrentStep('');
    }
  };

  return (
    <Card className="border-gray-700/50">
      <CardHeader>
        <CardTitle>📋 Submit Early Resolution Evidence</CardTitle>
        <CardDescription>
          Submit evidence to trigger early resolution. The oracle will analyze and verify this evidence.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-4 bg-gray-800/50 border border-gray-700/50 rounded-lg text-sm">
            <p className="font-semibold mb-2">How Early Resolution Works:</p>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
              <li>You submit evidence for early resolution</li>
              <li>Oracle analyzes if resolution is possible</li>
              <li>If confident (&gt;90%), market resolves early</li>
              <li>If not, waits for regular resolution time</li>
            </ol>
          </div>

          <div className="space-y-2">
            <Label htmlFor="evidence">Evidence</Label>
            <Textarea
              id="evidence"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Provide conclusive evidence for early resolution (e.g., official announcement, verified data source, etc.)"
              required
              className="min-h-[120px]"
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="justification">Justification for Early Resolution</Label>
            <Textarea
              id="justification"
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Why should this market be resolved early? What makes this evidence conclusive?"
              required
              className="min-h-[80px]"
              disabled={isSubmitting}
            />
          </div>

          {isSubmitting && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{currentStep}</span>
                <span className="text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          )}

          <Button
            type="submit"
            disabled={!account || isSubmitting || !evidence || !justification}
            className="w-full"
            variant="default"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <Spinner size="sm" />
                {currentStep || 'Processing...'}
              </span>
            ) : account ? (
              'Submit Early Resolution Evidence'
            ) : (
              'Connect Wallet to Submit'
            )}
          </Button>

          <div className="text-xs text-muted-foreground text-center">
            Oracle will analyze the evidence to determine if early resolution is possible.
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
