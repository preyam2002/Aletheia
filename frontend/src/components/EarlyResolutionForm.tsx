'use client';

import { useState } from 'react';
import { useCurrentAccount, useSignAndExecuteTransaction, useSuiClient } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { PACKAGE_ID } from '@/lib/suiClient';
import { encryptEvidence } from '@/lib/seal';
import { uploadToWalrus } from '@/lib/walrus';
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
  oraclePublicKey: string; // Oracle's public key for SEAL encryption
}

export function EarlyResolutionForm({
  marketId,
  marketStatement,
  oraclePublicKey,
}: EarlyResolutionFormProps) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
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
    setCurrentStep('Preparing encrypted evidence...');

    try {
      // Step 1: Prepare evidence data
      setProgress(10);
      const evidenceData = {
        statement: marketStatement,
        evidence,
        earlyResolutionJustification: justification,
        submitter: account.address,
        timestamp: Date.now(),
      };

      // Step 2: Encrypt with SEAL using oracle's address
      setCurrentStep('Encrypting with SEAL...');
      setProgress(30);

      // Encrypt evidence using SEAL - only oracle can decrypt
      // This uses Mysten SEAL (Sui Encrypted Archive Layer) for identity-based encryption
      // The oracle's address is the only one that can decrypt this evidence
      const encryptedData = await encryptEvidence(
        JSON.stringify(evidenceData),
        oraclePublicKey, // Oracle's address
        suiClient
      );

      console.log('✅ Evidence encrypted with SEAL (only oracle can decrypt)');

      // Step 3: Upload encrypted data to Walrus
      setCurrentStep('Uploading encrypted data to Walrus...');
      setProgress(60);

      // Upload the full encrypted data object (includes encrypted blob + metadata)
      const encryptedBlob = JSON.stringify(encryptedData);

      // Use the proper uploadToWalrus function which handles the API route proxy
      const uploadResult = await uploadToWalrus(encryptedBlob, 5);
      const sealBlobId = uploadResult.cid;

      if (!sealBlobId) {
        throw new Error('Failed to get blob ID from Walrus');
      }

      console.log('✅ Encrypted evidence uploaded to Walrus:', sealBlobId);

      // Step 4: Submit early resolution request
      setCurrentStep('Submitting resolution request...');
      setProgress(80);

      const tx = new Transaction();

      tx.moveCall({
        target: `${PACKAGE_ID}::early_resolution::request_early_resolution`,
        arguments: [
          tx.object(marketId),
          tx.pure.string(sealBlobId),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            setProgress(100);
            showToast(
              'Early resolution requested! Oracle will decrypt and analyze.',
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
    <Card className="glassmorphic border-gray-700/50">
      <CardHeader>
        <CardTitle>🔒 Submit Early Resolution Evidence (SEAL)</CardTitle>
        <CardDescription>
          Submit encrypted evidence to trigger early resolution. Only the oracle can
          decrypt and verify this evidence.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-4 bg-gray-800/50 border border-gray-700/50 rounded-lg text-sm">
            <p className="font-semibold mb-2">How Early Resolution Works:</p>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
              <li>You submit evidence encrypted with SEAL</li>
              <li>Only the oracle can decrypt it (private)</li>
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
              '🔒 Submit Encrypted Evidence (SEAL)'
            ) : (
              'Connect Wallet to Submit'
            )}
          </Button>

          <div className="text-xs text-muted-foreground text-center">
            Evidence is encrypted end-to-end. Only the oracle can decrypt it.
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
