"use client";

/**
 * VARIATION 3: ORGANIC/NATURAL
 * Earth tones, rounded shapes, soft shadows, nature-inspired
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function OrganicMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "Crypto", color: "#7c9473" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "Tech", color: "#a87c68" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "Finance", color: "#8a8d7f" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "Science", color: "#7d8c9e" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 via-amber-50 to-emerald-50">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Crimson+Pro:wght@300;400;600&family=Quattrocento:wght@400;700&display=swap');

        .organic-display {
          font-family: 'Crimson Pro', serif;
          font-weight: 300;
        }

        .organic-body {
          font-family: 'Quattrocento', serif;
        }

        .organic-blob {
          border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
          animation: blob 8s ease-in-out infinite;
        }

        @keyframes blob {
          0%, 100% { border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%; }
          25% { border-radius: 58% 42% 75% 25% / 76% 46% 54% 24%; }
          50% { border-radius: 50% 50% 33% 67% / 55% 27% 73% 45%; }
          75% { border-radius: 33% 67% 58% 42% / 63% 68% 32% 37%; }
        }

        .leaf-shadow {
          filter: drop-shadow(0 10px 30px rgba(0, 0, 0, 0.1))
                  drop-shadow(0 1px 3px rgba(0, 0, 0, 0.05));
        }

        .organic-texture {
          background-image:
            radial-gradient(at 40% 20%, rgba(139, 195, 74, 0.05) 0px, transparent 50%),
            radial-gradient(at 80% 0%, rgba(205, 164, 94, 0.05) 0px, transparent 50%),
            radial-gradient(at 0% 50%, rgba(156, 149, 132, 0.05) 0px, transparent 50%);
        }
      `}</style>

      {/* Header with Organic Shapes */}
      <div className="relative px-8 py-16 overflow-hidden">
        <div className="organic-texture absolute inset-0" />

        {/* Floating Blobs */}
        <div className="absolute top-10 right-20 w-64 h-64 bg-emerald-200/30 organic-blob blur-3xl" />
        <div className="absolute bottom-10 left-20 w-80 h-80 bg-amber-200/30 organic-blob blur-3xl" style={{ animationDelay: '-3s' }} />

        <div className="relative max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1 }}
          >
            <h1 className="organic-display text-7xl text-stone-800 mb-6 leading-tight">
              Cultivate
              <br />
              <span className="text-emerald-700">Predictions</span>
            </h1>
            <p className="organic-body text-lg text-stone-600 max-w-xl leading-relaxed">
              Where collective wisdom grows naturally, nurtured by data and
              community insight
            </p>
          </motion.div>

          {/* Organic Stats */}
          <div className="flex gap-8 mt-12">
            {[
              { label: 'Active Markets', value: '247', icon: '🌱' },
              { label: 'Total Volume', value: '$2.4M', icon: '🌿' },
              { label: 'Community', value: '12.5K', icon: '🍃' },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 + idx * 0.1, duration: 0.6 }}
                className="leaf-shadow bg-white/70 backdrop-blur-sm rounded-[2rem] px-6 py-4"
              >
                <div className="text-3xl mb-1">{stat.icon}</div>
                <div className="organic-body text-2xl text-stone-800 font-bold">{stat.value}</div>
                <div className="organic-body text-sm text-stone-500">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Markets */}
      <div className="max-w-6xl mx-auto px-8 pb-16">
        <div className="grid grid-cols-1 gap-6">
          {markets.map((market, idx) => (
            <motion.div
              key={market.id}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.15, duration: 0.8, type: "spring" }}
              className="group cursor-pointer"
            >
              <div className="relative overflow-hidden bg-white/80 backdrop-blur-md
                rounded-[3rem] p-8 leaf-shadow
                hover:bg-white/90 transition-all duration-500
                border border-stone-200/50">

                {/* Background Gradient Blob */}
                <div
                  className="absolute -right-20 -top-20 w-64 h-64 organic-blob opacity-20 group-hover:opacity-30 transition-opacity"
                  style={{ backgroundColor: market.color }}
                />

                <div className="relative flex items-start justify-between">
                  <div className="flex-1">
                    {/* Category Badge */}
                    <div className="inline-flex items-center gap-2 mb-4">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: market.color }}
                      />
                      <span className="organic-body text-sm text-stone-600">
                        {market.category}
                      </span>
                      <span className="text-stone-300">•</span>
                      <span className="organic-body text-sm text-stone-400">
                        ${(market.volume / 1000).toFixed(0)}K vol
                      </span>
                    </div>

                    <h3 className="organic-display text-4xl text-stone-900 mb-6 leading-snug pr-8">
                      {market.statement}
                    </h3>

                    {/* Probability Bar */}
                    <div className="mb-6">
                      <div className="flex items-center justify-between mb-2">
                        <span className="organic-body text-sm text-stone-500">Probability</span>
                        <span className="organic-body text-sm font-bold" style={{ color: market.color }}>
                          {market.prob}%
                        </span>
                      </div>
                      <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${market.prob}%` }}
                          transition={{ delay: 0.5 + idx * 0.1, duration: 1, type: "spring" }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: market.color }}
                        />
                      </div>
                    </div>

                    {/* Action Button */}
                    <button
                      className="organic-body px-8 py-3 rounded-full text-white font-semibold
                        hover:shadow-lg transition-all duration-300
                        group-hover:scale-105"
                      style={{ backgroundColor: market.color }}
                    >
                      Trade Market
                    </button>
                  </div>

                  {/* Large Probability Display */}
                  <div className="text-right ml-8">
                    <div className="organic-display text-9xl font-light opacity-20 group-hover:opacity-30 transition-opacity"
                      style={{ color: market.color }}>
                      {market.prob}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="text-center pb-12 organic-body text-stone-400 text-sm">
        <div className="flex items-center justify-center gap-2 mb-2">
          <span>🌍</span>
          <span>Powered by community wisdom</span>
          <span>🌍</span>
        </div>
        <div>Built with care on Sui blockchain</div>
      </div>
    </div>
  );
}
