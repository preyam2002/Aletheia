'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import SealedTradeForm from '../../components/SealedTradeForm';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4001';

interface SealedMarket {
  marketId: string;
  statement: string;
  category: string;
  currentProbability: number;
  totalVolume: number;
  liquidityParam: number;
  endTime: number;
  isResolved: boolean;
  outcome?: boolean;
  privacyMode: string;
  sealThreshold?: number;
  tradeCount: number;
}

export default function SealedMarketsPage() {
  const [markets, setMarkets] = useState<SealedMarket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMarket, setSelectedMarket] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'resolved'>('active');

  useEffect(() => {
    fetchSealedMarkets();
  }, [filter]);

  const fetchSealedMarkets = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/sealed-markets?status=${filter}&limit=50`
      );
      const data = await response.json();
      setMarkets(data.markets || []);
    } catch (error) {
      console.error('Error fetching sealed markets:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">🔒 Sealed Markets</h1>
        <p className="text-gray-600 dark:text-gray-400">
          Privacy-preserving prediction markets with SEAL on-chain encryption
        </p>
      </div>

      {/* Privacy notice */}
      <div className="mb-6 p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
        <div className="flex items-start gap-3">
          <span className="text-2xl">🔐</span>
          <div>
            <h3 className="font-semibold text-purple-900 dark:text-purple-100 mb-1">
              What are Sealed Markets?
            </h3>
            <p className="text-sm text-purple-800 dark:text-purple-200">
              Sealed markets use SEAL (Sui Encrypted Archive Layer) to encrypt all trade details
              on-chain. Only the market probability changes are visible - individual trader
              positions, amounts, and sides (YES/NO) remain completely private.
            </p>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setFilter('active')}
          className={`px-4 py-2 rounded font-medium transition ${
            filter === 'active'
              ? 'bg-purple-600 text-white'
              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
          }`}
        >
          Active Markets
        </button>
        <button
          onClick={() => setFilter('resolved')}
          className={`px-4 py-2 rounded font-medium transition ${
            filter === 'resolved'
              ? 'bg-purple-600 text-white'
              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
          }`}
        >
          Resolved Markets
        </button>
      </div>

      {/* Markets list */}
      {isLoading ? (
        <div className="text-center py-12">
          <div className="animate-spin text-4xl mb-4">⏳</div>
          <p className="text-gray-600 dark:text-gray-400">Loading sealed markets...</p>
        </div>
      ) : markets.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            No sealed markets found
          </p>
          <Link
            href="/create-market"
            className="inline-block px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded transition"
          >
            Create Sealed Market
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {markets.map((market) => (
            <div
              key={market.marketId}
              className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 hover:shadow-lg transition"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-200 text-xs font-medium rounded">
                      🔒 SEALED
                    </span>
                    <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs rounded">
                      {market.category}
                    </span>
                    {market.sealThreshold && (
                      <span className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 text-xs rounded">
                        Threshold: {market.sealThreshold}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-semibold mb-2">{market.statement}</h3>
                  <div className="flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                    <span>📊 {market.currentProbability.toFixed(1)}% YES</span>
                    <span>
                      💰 {(market.totalVolume / 1_000_000_000).toFixed(2)} SUI volume
                    </span>
                    <span>📝 {market.tradeCount} trades</span>
                    {!market.isResolved && (
                      <span>
                        ⏰ Ends{' '}
                        {new Date(market.endTime).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                {/* Probability bar */}
                <div className="ml-4 w-32">
                  <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-green-500 to-green-600"
                      style={{ width: `${market.currentProbability}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs mt-1 text-gray-500">
                    <span>NO</span>
                    <span>YES</span>
                  </div>
                </div>
              </div>

              {/* Resolved outcome */}
              {market.isResolved && (
                <div className="mb-4 p-3 bg-gray-100 dark:bg-gray-700 rounded">
                  <p className="text-sm font-medium">
                    Resolved:{' '}
                    <span
                      className={
                        market.outcome ? 'text-green-600' : 'text-red-600'
                      }
                    >
                      {market.outcome ? 'YES' : 'NO'}
                    </span>
                  </p>
                </div>
              )}

              {/* Trade form (for active markets) */}
              {!market.isResolved && selectedMarket === market.marketId ? (
                <div className="mt-4 border-t pt-4">
                  <SealedTradeForm
                    marketId={market.marketId}
                    currentProbability={market.currentProbability}
                    liquidityParam={market.liquidityParam}
                  />
                </div>
              ) : (
                !market.isResolved && (
                  <button
                    onClick={() =>
                      setSelectedMarket(
                        selectedMarket === market.marketId ? null : market.marketId
                      )
                    }
                    className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded transition"
                  >
                    {selectedMarket === market.marketId ? 'Hide' : 'Trade Privately'}
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      )}

      {/* How SEAL works */}
      <div className="mt-12 p-6 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <h2 className="text-xl font-bold mb-4">How SEAL Encryption Works</h2>
        <div className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
          <div className="flex items-start gap-3">
            <span className="text-xl">1️⃣</span>
            <div>
              <strong>Local Encryption:</strong> Your trade data (YES/NO, amount) is encrypted
              on your device using SEAL before being sent to the blockchain.
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-xl">2️⃣</span>
            <div>
              <strong>On-Chain Storage:</strong> The encrypted trade is stored directly on the
              Sui blockchain as part of your transaction.
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-xl">3️⃣</span>
            <div>
              <strong>On-Chain Decryption:</strong> The smart contract decrypts your trade
              using threshold cryptography (BLS12-381) and executes it via the LMSR pricing formula.
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-xl">4️⃣</span>
            <div>
              <strong>Privacy Preserved:</strong> Only the market probability change is visible
              on-chain. Your individual trade details remain encrypted forever.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
