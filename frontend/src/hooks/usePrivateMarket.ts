/**
 * React hook for private market interactions
 */

import { useState, useCallback } from 'react';
import { useSignAndExecuteTransaction, useSuiClient } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import {
  encryptPrivateTrade,
  buildSubmitTradeTransaction,
  buildClaimTransaction,
  getPositionFromTee,
  requestClaimApproval,
  estimateTradeCost,
  PrivateTradeData,
  UserPosition,
  ClaimApproval,
} from '@/lib/privateMarket';

const PACKAGE_ID = process.env.NEXT_PUBLIC_PRIVATE_MARKET_PACKAGE_ID || '';

interface UsePrivateMarketOptions {
  marketId: string;
  enclaveId?: string;
  configId?: string;
}

interface TradeResult {
  digest: string;
  success: boolean;
}

export function usePrivateMarket({
  marketId,
  enclaveId,
  configId,
}: UsePrivateMarketOptions) {
  const suiClient = useSuiClient();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Submit an encrypted trade
   * 1. Encrypt trade data with SEAL
   * 2. Submit only encrypted data to chain
   * 3. TEE processes asynchronously
   */
  const submitTrade = useCallback(
    async (
      outcomeIndex: number,
      amount: number,
      paymentAmount: bigint
    ): Promise<TradeResult> => {
      setIsSubmitting(true);
      setError(null);

      try {
        // 1. Encrypt trade data
        console.log('Encrypting trade...');
        const trade: PrivateTradeData = { outcomeIndex, amount };
        const encrypted = await encryptPrivateTrade(trade, marketId, suiClient);

        // 2. Build transaction
        console.log('Building transaction...');
        const tx = new Transaction();
        buildSubmitTradeTransaction(
          tx,
          marketId,
          encrypted.encryptedBytes,
          encrypted.encryptionId,
          paymentAmount,
          PACKAGE_ID
        );

        // 3. Sign and execute
        console.log('Submitting encrypted trade...');
        const result = await signAndExecute({
          transaction: tx,
        });

        console.log('Trade submitted:', result.digest);

        return {
          digest: result.digest,
          success: true,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
        console.error('Trade submission failed:', err);
        return {
          digest: '',
          success: false,
        };
      } finally {
        setIsSubmitting(false);
      }
    },
    [marketId, suiClient, signAndExecute]
  );

  /**
   * Get user's position from TEE
   */
  const getPosition = useCallback(
    async (userAddress: string): Promise<UserPosition | null> => {
      try {
        return await getPositionFromTee(marketId, userAddress);
      } catch (err) {
        console.error('Failed to get position:', err);
        return null;
      }
    },
    [marketId]
  );

  /**
   * Claim winnings after market resolution
   * 1. Request claim approval from TEE
   * 2. Submit claim transaction with TEE signature
   */
  const claimWinnings = useCallback(
    async (userAddress: string): Promise<TradeResult> => {
      if (!enclaveId || !configId) {
        return { digest: '', success: false };
      }

      setIsClaiming(true);
      setError(null);

      try {
        // 1. Get claim approval from TEE
        console.log('Requesting claim approval from TEE...');
        const approval = await requestClaimApproval(marketId, userAddress);

        if (approval.amount === 0) {
          throw new Error('No winnings to claim');
        }

        console.log(`Claim approved: ${approval.amount} MIST`);

        // 2. Build and submit claim transaction
        const tx = new Transaction();
        buildClaimTransaction(
          tx,
          marketId,
          enclaveId,
          configId,
          approval,
          PACKAGE_ID
        );

        const result = await signAndExecute({
          transaction: tx,
        });

        console.log('Claim submitted:', result.digest);

        return {
          digest: result.digest,
          success: true,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
        console.error('Claim failed:', err);
        return {
          digest: '',
          success: false,
        };
      } finally {
        setIsClaiming(false);
      }
    },
    [marketId, enclaveId, configId, signAndExecute]
  );

  /**
   * Estimate cost for a trade
   */
  const estimateCost = useCallback(
    async (
      outcomeIndex: number,
      shares: number
    ): Promise<{ cost: number; fee: number; total: number } | null> => {
      try {
        return await estimateTradeCost(marketId, outcomeIndex, shares);
      } catch (err) {
        console.error('Failed to estimate cost:', err);
        return null;
      }
    },
    [marketId]
  );

  return {
    submitTrade,
    getPosition,
    claimWinnings,
    estimateCost,
    isSubmitting,
    isClaiming,
    error,
  };
}

export default usePrivateMarket;
