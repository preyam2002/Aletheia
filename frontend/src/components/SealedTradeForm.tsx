'use client';

import { useState } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { useSealedMarket } from '../hooks/useSealedMarket';
import { encryptTradeData } from '../lib/sealEncryption';

interface SealedTradeFormProps {
  marketId: string;
  currentProbability: number;
  liquidityParam: number;
}

export default function SealedTradeForm({
  marketId,
  currentProbability,
  liquidityParam,
}: SealedTradeFormProps) {
  const account = useCurrentAccount();
  const { executeSealedTrade, isLoading } = useSealedMarket(marketId);

  const [side, setSide] = useState<'YES' | 'NO'>('YES');
  const [amount, setAmount] = useState('');
  const [estimatedCost, setEstimatedCost] = useState<number>(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!account || !amount || parseFloat(amount) <= 0) {
      return;
    }

    try {
      await executeSealedTrade({
        side: side === 'YES',
        amount: parseFloat(amount) * 1_000_000_000, // Convert to MIST
      });

      // Reset form
      setAmount('');
    } catch (error) {
      console.error('Error executing sealed trade:', error);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold mb-4">
        🔒 Private Trade (SEAL Encrypted)
      </h3>

      <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded border border-blue-200 dark:border-blue-800">
        <p className="text-sm text-blue-800 dark:text-blue-200">
          <strong>Privacy Notice:</strong> Your trade details (side, amount) will be encrypted
          on-chain. Only the market probability change will be visible to others.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Side selection */}
        <div>
          <label className="block text-sm font-medium mb-2">Prediction</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSide('YES')}
              className={`px-4 py-2 rounded font-medium transition ${
                side === 'YES'
                  ? 'bg-green-500 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
              }`}
            >
              YES ({currentProbability.toFixed(1)}%)
            </button>
            <button
              type="button"
              onClick={() => setSide('NO')}
              className={`px-4 py-2 rounded font-medium transition ${
                side === 'NO'
                  ? 'bg-red-500 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
              }`}
            >
              NO ({(100 - currentProbability).toFixed(1)}%)
            </button>
          </div>
        </div>

        {/* Amount input */}
        <div>
          <label className="block text-sm font-medium mb-2">
            Amount (SUI)
          </label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min="0.001"
            step="0.001"
            placeholder="0.00"
            className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Privacy indicator */}
        <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded border border-purple-200 dark:border-purple-800">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-xl">🔐</span>
            <div>
              <p className="font-medium text-purple-800 dark:text-purple-200">
                End-to-End Encrypted
              </p>
              <p className="text-xs text-purple-600 dark:text-purple-300">
                Trade encrypted with SEAL • Decrypted on-chain by smart contract
              </p>
            </div>
          </div>
        </div>

        {/* Estimated cost (approximate, since we can't calculate exact LMSR cost client-side for privacy) */}
        {amount && parseFloat(amount) > 0 && (
          <div className="text-sm text-gray-600 dark:text-gray-400">
            <p>Estimated cost: ~{amount} SUI (+ 0.3% fee)</p>
            <p className="text-xs mt-1">
              Actual cost calculated by LMSR formula on-chain
            </p>
          </div>
        )}

        {/* Submit button */}
        <button
          type="submit"
          disabled={!account || !amount || parseFloat(amount) <= 0 || isLoading}
          className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-semibold py-3 px-4 rounded transition"
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="animate-spin">⏳</span>
              Encrypting & Submitting...
            </span>
          ) : (
            `Trade ${side} (Private)`
          )}
        </button>

        {!account && (
          <p className="text-sm text-center text-gray-500">
            Connect wallet to trade
          </p>
        )}
      </form>

      {/* How it works */}
      <details className="mt-6 text-sm">
        <summary className="cursor-pointer font-medium text-gray-700 dark:text-gray-300">
          How does SEAL encryption work?
        </summary>
        <div className="mt-2 space-y-2 text-gray-600 dark:text-gray-400">
          <p>
            1. <strong>Encryption:</strong> Your trade data (YES/NO, amount) is encrypted
            locally using SEAL (Sui Encrypted Archive Layer).
          </p>
          <p>
            2. <strong>On-Chain Storage:</strong> The encrypted data is stored directly
            on the Sui blockchain in the transaction.
          </p>
          <p>
            3. <strong>On-Chain Decryption:</strong> The smart contract decrypts your trade
            using threshold cryptography (BLS12-381) and executes it via LMSR.
          </p>
          <p>
            4. <strong>Privacy:</strong> Only the aggregate market probability change is
            visible. Your trade details remain encrypted forever.
          </p>
        </div>
      </details>
    </div>
  );
}
