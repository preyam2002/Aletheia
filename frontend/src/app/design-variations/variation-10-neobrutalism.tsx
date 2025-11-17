"use client";

/**
 * VARIATION 10: NEO-BRUTALISM
 * Colorful but bold, thick borders, shadows, playful geometry, flat colors
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function NeoBrutalistMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "Crypto", color: "#6366F1", bgColor: "#EEF2FF" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "Tech", color: "#EC4899", bgColor: "#FCE7F3" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "Finance", color: "#F59E0B", bgColor: "#FEF3C7" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "Science", color: "#10B981", bgColor: "#D1FAE5" },
  ];

  return (
    <div className="min-h-screen bg-yellow-100">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;600;700&family=DM+Sans:wght@400;500;700&display=swap');

        .neo-display {
          font-family: 'Space Grotesk', sans-serif;
          font-weight: 700;
        }

        .neo-body {
          font-family: 'DM Sans', sans-serif;
        }

        .neo-shadow {
          box-shadow: 8px 8px 0px 0px rgba(0, 0, 0, 1);
        }

        .neo-shadow-sm {
          box-shadow: 4px 4px 0px 0px rgba(0, 0, 0, 1);
        }

        .neo-shadow-lg {
          box-shadow: 12px 12px 0px 0px rgba(0, 0, 0, 1);
        }

        .neo-hover:hover {
          transform: translate(4px, 4px);
          box-shadow: 4px 4px 0px 0px rgba(0, 0, 0, 1);
        }

        .neo-border {
          border: 4px solid black;
        }

        .rotate-slight {
          transform: rotate(-1deg);
        }

        .rotate-slight-reverse {
          transform: rotate(1deg);
        }
      `}</style>

      {/* Header - Bold and Playful */}
      <header className="p-8 bg-white neo-border border-b-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-start justify-between flex-wrap gap-6">
            <div>
              <motion.div
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.6 }}
              >
                <div className="neo-body text-sm font-bold uppercase tracking-wider mb-4 inline-block bg-yellow-300 neo-border px-4 py-2 neo-shadow-sm rotate-slight">
                  Welcome! 👋
                </div>

                <h1 className="neo-display text-8xl mb-4 leading-none">
                  PREDICTION
                  <br />
                  <span className="text-indigo-600">MARKETS</span>
                </h1>

                <p className="neo-body text-lg max-w-xl text-gray-700">
                  Trade on the future with style. Bold predictions, bold design.
                </p>
              </motion.div>
            </div>

            {/* Stats Cards */}
            <div className="flex gap-4 flex-wrap">
              {[
                { label: 'Markets', value: '247', bg: '#FEF3C7', color: '#F59E0B' },
                { label: 'Volume', value: '$2.4M', bg: '#D1FAE5', color: '#10B981' },
                { label: 'Users', value: '12.5K', bg: '#EEF2FF', color: '#6366F1' },
              ].map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    delay: idx * 0.1,
                    type: "spring",
                    stiffness: 200,
                  }}
                  className="neo-border neo-shadow-sm p-4 rotate-slight-reverse"
                  style={{ backgroundColor: stat.bg }}
                >
                  <div className="neo-display text-4xl mb-1" style={{ color: stat.color }}>
                    {stat.value}
                  </div>
                  <div className="neo-body text-xs font-bold uppercase">{stat.label}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Markets Grid - Bold Cards */}
      <main className="p-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {markets.map((market, idx) => (
              <motion.div
                key={market.id}
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: idx * 0.15,
                  duration: 0.5,
                  type: "spring",
                  stiffness: 100,
                }}
                className="cursor-pointer"
              >
                <div
                  className="neo-border neo-shadow-lg neo-hover transition-all duration-200"
                  style={{ backgroundColor: market.bgColor }}
                >
                  <div className="p-8">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-6">
                      <div
                        className="neo-body font-bold uppercase text-sm px-4 py-2 neo-border neo-shadow-sm bg-white"
                        style={{ color: market.color }}
                      >
                        {market.category}
                      </div>
                      <div className="neo-body text-xs bg-black text-white px-3 py-2 neo-border">
                        #{String(market.id).padStart(3, '0')}
                      </div>
                    </div>

                    {/* Statement */}
                    <h3 className="neo-display text-3xl mb-6 leading-tight">
                      {market.statement}
                    </h3>

                    {/* Volume Info */}
                    <div className="mb-6 neo-body text-sm flex items-center gap-3">
                      <span className="font-bold">Volume:</span>
                      <span className="bg-white neo-border px-3 py-1 font-bold">
                        ${(market.volume / 1000).toFixed(0)}K
                      </span>
                      <span className="bg-white neo-border px-3 py-1 font-bold">
                        🔥 {234 + idx * 100} traders
                      </span>
                    </div>

                    {/* Probability Section */}
                    <div className="mb-6">
                      <div className="flex items-end justify-between mb-3">
                        <span className="neo-body text-sm font-bold uppercase">
                          Probability
                        </span>
                        <div
                          className="neo-display text-6xl leading-none"
                          style={{ color: market.color }}
                        >
                          {market.prob}%
                        </div>
                      </div>

                      {/* Bold Progress Bar */}
                      <div className="h-8 bg-white neo-border relative overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${market.prob}%` }}
                          transition={{
                            delay: 0.5 + idx * 0.1,
                            duration: 1,
                            type: "spring",
                          }}
                          className="h-full"
                          style={{ backgroundColor: market.color }}
                        />
                        {/* Progress Text */}
                        <div className="absolute inset-0 flex items-center justify-center neo-body text-xs font-bold mix-blend-difference text-white">
                          {market.prob > 50 ? 'LIKELY' : market.prob > 30 ? 'POSSIBLE' : 'UNLIKELY'}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <button
                        className="flex-1 neo-body font-bold uppercase py-4 neo-border neo-shadow-sm bg-white hover:bg-black hover:text-white transition-all"
                        style={{ color: market.color }}
                      >
                        Trade Now →
                      </button>
                      <button className="neo-body font-bold px-6 py-4 neo-border neo-shadow-sm bg-white hover:bg-black hover:text-white transition-all">
                        📊
                      </button>
                    </div>

                    {/* Decorative Corner Element */}
                    <div
                      className="absolute -bottom-2 -right-2 w-16 h-16 neo-border"
                      style={{ backgroundColor: market.color }}
                    />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </main>

      {/* CTA Section */}
      <section className="p-8 mt-8">
        <div className="max-w-4xl mx-auto">
          <div className="bg-gradient-to-r from-indigo-600 to-pink-600 neo-border neo-shadow-lg p-12 text-white text-center rotate-slight">
            <h2 className="neo-display text-5xl mb-4">
              Ready to Start Trading?
            </h2>
            <p className="neo-body text-xl mb-8 opacity-90">
              Join 12,500+ traders making bold predictions on the future
            </p>
            <button className="neo-body font-bold uppercase px-12 py-5 bg-yellow-300 text-black neo-border neo-shadow-sm hover:bg-yellow-400 transition-all">
              Get Started Now →
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="p-8 mt-12 bg-black text-white neo-border border-t-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between flex-wrap gap-6">
            <div className="neo-display text-2xl">ALETHEIA</div>
            <div className="neo-body text-sm">
              Built on <span className="font-bold">SUI</span> blockchain
            </div>
            <div className="neo-body text-sm">© 2025 • All rights reserved</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
