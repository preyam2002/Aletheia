import { useState, useEffect } from 'react';
import { useCurrentAccount, useSuiClient } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { PACKAGE_ID } from '@/lib/suiClient';
import { LMSRMarket } from './useLMSRMarkets';

export interface UserPosition {
  marketId: string;
  statement: string;
  yesShares: number; // in SUI (already divided by 1_000_000_000)
  noShares: number; // in SUI
  yesSharesRaw: bigint; // raw value from contract
  noSharesRaw: bigint; // raw value from contract
  currentProbabilityYes: number; // basis points (0-10000)
  estimatedValue: number; // current market value in SUI
  isResolved: boolean;
  outcome?: boolean;
  closeTime: number;
}

interface UseUserPositionsReturn {
  positions: UserPosition[];
  loading: boolean;
  error: string | null;
  totalValue: number;
  refetch: () => Promise<void>;
}

export function useUserPositions(markets: LMSRMarket[]): UseUserPositionsReturn {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const [positions, setPositions] = useState<UserPosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPositions = async () => {
    if (!account || markets.length === 0) {
      setPositions([]);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      console.log(`📊 [Positions] Fetching positions for ${account.address}`);
      const userPositions: UserPosition[] = [];

      // Query each market for user's shares
      for (const market of markets) {
        try {
          // Query YES shares
          const txYes = new Transaction();
          txYes.setSender(account.address);
          txYes.moveCall({
            target: `${PACKAGE_ID}::lmsr_simple::get_user_yes_shares`,
            arguments: [
              txYes.object(market.id),
              txYes.pure.address(account.address),
            ],
          });

          const resultYes = await suiClient.devInspectTransactionBlock({
            sender: account.address,
            transactionBlock: await txYes.build({ client: suiClient }),
          });

          // Query NO shares
          const txNo = new Transaction();
          txNo.setSender(account.address);
          txNo.moveCall({
            target: `${PACKAGE_ID}::lmsr_simple::get_user_no_shares`,
            arguments: [
              txNo.object(market.id),
              txNo.pure.address(account.address),
            ],
          });

          const resultNo = await suiClient.devInspectTransactionBlock({
            sender: account.address,
            transactionBlock: await txNo.build({ client: suiClient }),
          });

          // Parse YES shares
          let yesSharesRaw = 0n;
          if (resultYes.results?.[0]?.returnValues?.[0]) {
            const [bytes] = resultYes.results[0].returnValues[0];
            yesSharesRaw = parseBigIntFromBytes(bytes);
          }

          // Parse NO shares
          let noSharesRaw = 0n;
          if (resultNo.results?.[0]?.returnValues?.[0]) {
            const [bytes] = resultNo.results[0].returnValues[0];
            noSharesRaw = parseBigIntFromBytes(bytes);
          }

          // Only add if user has shares
          if (yesSharesRaw > 0n || noSharesRaw > 0n) {
            const yesShares = Number(yesSharesRaw) / 1_000_000_000;
            const noShares = Number(noSharesRaw) / 1_000_000_000;

            // Calculate estimated value based on current probability
            const probYes = market.probabilityYes / 10000; // convert from basis points
            const probNo = 1 - probYes;
            const estimatedValue = yesShares * probYes + noShares * probNo;

            userPositions.push({
              marketId: market.id,
              statement: market.statement,
              yesShares,
              noShares,
              yesSharesRaw,
              noSharesRaw,
              currentProbabilityYes: market.probabilityYes,
              estimatedValue,
              isResolved: market.isResolved,
              outcome: market.outcome,
              closeTime: market.closeTime,
            });
          }
        } catch (err) {
          console.error(`Error fetching position for market ${market.id}:`, err);
          // Continue with next market
        }
      }

      console.log(`✅ [Positions] Found ${userPositions.length} positions`);
      setPositions(userPositions);
    } catch (err) {
      console.error('Error fetching user positions:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch positions');
      setPositions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPositions();
  }, [account?.address, markets.length]);

  // Calculate total value
  const totalValue = positions.reduce((sum, pos) => sum + pos.estimatedValue, 0);

  return {
    positions,
    loading,
    error,
    totalValue,
    refetch: fetchPositions,
  };
}

// Helper function to parse u64 from base64 bytes (little-endian)
function parseBigIntFromBytes(base64Bytes: string): bigint {
  const binaryString = atob(base64Bytes);
  const uint8Array = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    uint8Array[i] = binaryString.charCodeAt(i);
  }

  // Read as little-endian u64 (8 bytes)
  let value = 0n;
  for (let i = 0; i < Math.min(8, uint8Array.length); i++) {
    value += BigInt(uint8Array[i]) << (BigInt(i) * 8n);
  }
  return value;
}
