"use client";

/**
 * VARIATION 1: BRUTALIST/RAW
 * Heavy typography, stark black/white, geometric blocks, no curves
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function BrutalistMarkets() {
  const [filter, setFilter] = useState("all");

  const markets = [
    { id: 1, statement: "ETH REACHES $5000 BY END OF 2025", prob: 73, volume: 45000, category: "CRYPTO" },
    { id: 2, statement: "AI PASSES TURING TEST IN 2025", prob: 42, volume: 32000, category: "TECH" },
    { id: 3, statement: "RECESSION HITS US ECONOMY Q1 2025", prob: 58, volume: 89000, category: "FINANCE" },
    { id: 4, statement: "SPACEX LANDS ON MARS BY 2026", prob: 28, volume: 67000, category: "SCIENCE" },
    { id: 5, statement: "BITCOIN SURPASSES GOLD MARKET CAP", prob: 61, volume: 120000, category: "CRYPTO" },
  ];

  return (
    <div className="min-h-screen bg-black text-white font-mono">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Archivo+Black&family=Space+Mono:wght@400;700&display=swap');

        .brutalist-title {
          font-family: 'Archivo Black', sans-serif;
          text-transform: uppercase;
          letter-spacing: -0.05em;
          line-height: 0.85;
        }

        .brutalist-mono {
          font-family: 'Space Mono', monospace;
        }
      `}</style>

      {/* Header - Massive Typography */}
      <div className="border-b-8 border-white p-8">
        <h1 className="brutalist-title text-[12vw] leading-none mb-4">
          PREDICTION
          <br />
          MARKETS
        </h1>
        <div className="flex gap-4 text-sm brutalist-mono font-bold">
          <div className="border-4 border-white px-6 py-3 bg-white text-black">
            ACTIVE: 247
          </div>
          <div className="border-4 border-white px-6 py-3">
            VOLUME: $2.4M
          </div>
          <div className="border-4 border-white px-6 py-3">
            USERS: 12.5K
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="border-b-4 border-white p-8 brutalist-mono">
        <div className="flex gap-0">
          {['ALL', 'CRYPTO', 'TECH', 'FINANCE', 'SCIENCE'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f.toLowerCase())}
              className={`border-4 border-white px-8 py-4 text-sm font-bold transition-all
                ${filter === f.toLowerCase()
                  ? 'bg-white text-black'
                  : 'bg-black text-white hover:bg-white hover:text-black'
                }
                ${f !== 'ALL' ? '-ml-1' : ''}
              `}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Markets Grid */}
      <div className="p-8">
        <div className="grid grid-cols-1 gap-0">
          {markets.map((market, idx) => (
            <motion.div
              key={market.id}
              initial={{ x: -100, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: idx * 0.1 }}
              className="border-4 border-white p-8 -mt-1 hover:bg-white hover:text-black transition-all cursor-pointer group"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="brutalist-mono text-xs font-bold mb-2 opacity-60">
                    [{market.category}] ID:{market.id.toString().padStart(4, '0')}
                  </div>
                  <h3 className="brutalist-title text-3xl mb-4 leading-tight">
                    {market.statement}
                  </h3>
                  <div className="brutalist-mono text-sm opacity-80">
                    VOL: ${(market.volume / 1000).toFixed(0)}K
                  </div>
                </div>

                <div className="text-right ml-8">
                  <div className="brutalist-mono text-xs mb-2">PROBABILITY</div>
                  <div className="brutalist-title text-7xl leading-none">
                    {market.prob}
                    <span className="text-4xl">%</span>
                  </div>

                  {/* Probability Bar */}
                  <div className="w-32 h-4 border-4 border-current mt-4 relative">
                    <div
                      className="h-full bg-current"
                      style={{ width: `${market.prob}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-6 flex gap-4">
                <div className="border-4 border-current px-6 py-2 brutalist-mono font-bold text-sm
                  group-hover:bg-black group-hover:text-white transition-all">
                  TRADE NOW →
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t-8 border-white p-8 brutalist-mono text-sm mt-16">
        <div className="grid grid-cols-3 gap-8">
          <div>
            <div className="font-bold mb-2">BLOCKCHAIN</div>
            <div className="opacity-60">SUI NETWORK</div>
          </div>
          <div>
            <div className="font-bold mb-2">ORACLE</div>
            <div className="opacity-60">DECENTRALIZED</div>
          </div>
          <div>
            <div className="font-bold mb-2">STATUS</div>
            <div className="opacity-60">FULLY OPERATIONAL</div>
          </div>
        </div>
      </div>
    </div>
  );
}
