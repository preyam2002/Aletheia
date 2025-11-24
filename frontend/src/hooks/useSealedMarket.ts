import { useState } from 'react';
import { useSignAndExecuteTransaction, useSuiClient } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { encryptTradeData, requestDerivedKeys } from '../lib/sealEncryption';

const SEALED_LMSR_PACKAGE_ID = process.env.NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID || process.env.NEXT_PUBLIC_PACKAGE_ID;
const SEALED_TREASURY_ID = process.env.NEXT_PUBLIC_SEALED_TREASURY_ID;

interface TradeData {
  side: boolean; // true = YES, false = NO
  amount: number; // in MIST
}

export function useSealedMarket(marketId: string) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suiClient = useSuiClient();
  const { mutate: signAndExecuteTransaction } = useSignAndExecuteTransaction();

  const executeSealedTrade = async (trade: TradeData) => {
    setIsLoading(true);
    setError(null);

    try {
      console.log('🔒 Encrypting trade data with SEAL...');

      // Step 1: Encrypt trade data
      const { encryptedBytes, encryptionId, packageIdBytes } = await encryptTradeData(
        trade,
        suiClient as any
      );

      console.log('🔑 Requesting derived keys from SEAL key servers...');

      // Step 2: Request derived keys from SEAL key servers
      const derivedKeys = await requestDerivedKeys({
        marketId,
        encryptedObject: encryptedBytes,
        encryptionId,
        packageId: SEALED_LMSR_PACKAGE_ID!,
      });

      console.log('📝 Building transaction...');

      // Step 3: Build transaction
      const tx = new Transaction();

      // Calculate payment (approximate, actual calculated on-chain)
      const estimatedPayment = Math.ceil(trade.amount * 1.003); // Add 0.3% fee buffer

      const [coin] = tx.splitCoins(tx.gas, [estimatedPayment]);

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

      tx.moveCall({
        target: `${SEALED_LMSR_PACKAGE_ID}::sealed_lmsr::execute_sealed_trade`,
        arguments: [
          tx.object(marketId),
          tx.object(SEALED_TREASURY_ID!),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure(new Uint8Array(encryptedBytes)),
          tx.pure.vector('vector<u8>', derivedKeys),
          coin,
        ],
      });

      console.log('✍️ Signing and executing transaction...');

      // Step 4: Sign and execute
      return new Promise((resolve, reject) => {
        signAndExecuteTransaction(
          {
            transaction: tx as any,
          },
          {
            onSuccess: (result) => {
              console.log('✅ Sealed trade executed successfully');
              setIsLoading(false);
              resolve(result);
            },
            onError: (err) => {
              console.error('❌ Error executing sealed trade:', err);
              setError(err.message);
              setIsLoading(false);
              reject(err);
            },
          }
        );
      });
    } catch (err: any) {
      console.error('❌ Error in sealed trade:', err);
      setError(err.message);
      setIsLoading(false);
      throw err;
    }
  };

  return {
    executeSealedTrade,
    isLoading,
    error,
  };
}
