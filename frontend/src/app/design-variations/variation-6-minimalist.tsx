"use client";

/**
 * VARIATION 6: MINIMALIST/REFINED
 * Extreme whitespace, monochromatic, precise typography, zen simplicity
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function MinimalistMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "Crypto" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "Tech" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "Finance" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "Science" },
  ];

  return (
    <div className="min-h-screen bg-white text-black">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Libre+Baskerville:wght@400;700&family=Inter:wght@300;400;500&display=swap');

        .mini-serif {
          font-family: 'Libre Baskerville', serif;
        }

        .mini-sans {
          font-family: 'Inter', sans-serif;
          font-weight: 300;
          letter-spacing: 0.02em;
        }

        .mini-divider {
          width: 40px;
          height: 1px;
          background: black;
          margin: 0;
        }

        .mini-hover-line {
          position: relative;
        }

        .mini-hover-line::after {
          content: '';
          position: absolute;
          bottom: -2px;
          left: 0;
          width: 0;
          height: 1px;
          background: black;
          transition: width 0.3s ease;
        }

        .mini-hover-line:hover::after {
          width: 100%;
        }
      `}</style>

      {/* Header - Ultra Minimal */}
      <header className="px-12 py-20 max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1 }}
        >
          <div className="mini-sans text-xs tracking-widest uppercase mb-8">
            Prediction Markets
          </div>

          <h1 className="mini-serif text-6xl mb-16 leading-tight max-w-3xl">
            Truth emerges from collective wisdom
          </h1>

          <div className="mini-divider mb-12" />

          <div className="grid grid-cols-3 gap-16 max-w-2xl">
            <div>
              <div className="mini-sans text-xs uppercase tracking-wider text-gray-500 mb-2">
                Markets
              </div>
              <div className="mini-serif text-3xl">247</div>
            </div>
            <div>
              <div className="mini-sans text-xs uppercase tracking-wider text-gray-500 mb-2">
                Volume
              </div>
              <div className="mini-serif text-3xl">$2.4M</div>
            </div>
            <div>
              <div className="mini-sans text-xs uppercase tracking-wider text-gray-500 mb-2">
                Participants
              </div>
              <div className="mini-serif text-3xl">12.5K</div>
            </div>
          </div>
        </motion.div>
      </header>

      {/* Markets - Maximum Whitespace */}
      <main className="px-12 pb-32 max-w-7xl mx-auto">
        <div className="space-y-32">
          {markets.map((market, idx) => (
            <motion.article
              key={market.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.2, duration: 0.8 }}
              className="group cursor-pointer"
            >
              {/* Minimalist Divider */}
              <div className="w-full h-px bg-gray-200 mb-12" />

              <div className="grid grid-cols-12 gap-8">
                {/* Left: Number */}
                <div className="col-span-2">
                  <div className="mini-sans text-sm text-gray-400">
                    {String(idx + 1).padStart(2, '0')}
                  </div>
                </div>

                {/* Center: Content */}
                <div className="col-span-7">
                  <div className="mini-sans text-xs uppercase tracking-widest text-gray-500 mb-6">
                    {market.category}
                  </div>

                  <h2 className="mini-serif text-4xl leading-tight mb-8 max-w-2xl mini-hover-line">
                    {market.statement}
                  </h2>

                  <div className="mini-sans text-sm text-gray-600 space-y-3 mb-8">
                    <div className="flex items-center gap-4">
                      <span className="text-gray-400">Volume</span>
                      <span>${(market.volume / 1000).toFixed(0)}K</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-gray-400">Status</span>
                      <span>Active</span>
                    </div>
                  </div>

                  <button className="mini-sans text-sm border-b border-black pb-1 hover:pb-2 transition-all duration-300">
                    View Market →
                  </button>
                </div>

                {/* Right: Probability */}
                <div className="col-span-3 flex flex-col items-end justify-between">
                  <div>
                    <div className="mini-sans text-xs text-gray-400 mb-2 text-right">
                      Probability
                    </div>
                    <div className="mini-serif text-7xl text-right leading-none">
                      {market.prob}
                    </div>
                    <div className="mini-sans text-right text-gray-400 text-sm mt-1">
                      percent
                    </div>
                  </div>

                  {/* Minimal Progress */}
                  <div className="w-full">
                    <div className="h-px bg-gray-200 relative overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${market.prob}%` }}
                        transition={{ delay: 0.5 + idx * 0.2, duration: 1.5, ease: "easeOut" }}
                        className="h-full bg-black"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </main>

      {/* Footer - Minimal */}
      <footer className="px-12 py-16 border-t border-gray-200">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="mini-sans text-xs text-gray-400">
            Built on Sui
          </div>
          <div className="mini-sans text-xs text-gray-400">
            © 2025 Aletheia
          </div>
        </div>
      </footer>
    </div>
  );
}
