"use client";

/**
 * VARIATION 9: SOFT/PASTEL
 * Dreamy gradients, rounded corners, gentle animations, kawaii aesthetic
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function PastelMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "Crypto", color: "#FFB5E8", icon: "💎" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "Tech", color: "#B5DEFF", icon: "🤖" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "Finance", color: "#D4B5FF", icon: "💰" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "Science", color: "#FFCCB5", icon: "🚀" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-50 via-purple-50 to-blue-50">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Nunito:wght@300;400;600;700;800&family=Quicksand:wght@300;400;600;700&display=swap');

        .pastel-display {
          font-family: 'Nunito', sans-serif;
          font-weight: 800;
        }

        .pastel-body {
          font-family: 'Quicksand', sans-serif;
        }

        .float-gentle {
          animation: float-gentle 6s ease-in-out infinite;
        }

        @keyframes float-gentle {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }

        .pulse-soft {
          animation: pulse-soft 3s ease-in-out infinite;
        }

        @keyframes pulse-soft {
          0%, 100% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.1); opacity: 0.8; }
        }

        .bubble {
          border-radius: 50%;
          background: radial-gradient(circle at 30% 30%, rgba(255, 255, 255, 0.8), rgba(255, 255, 255, 0.2));
          box-shadow:
            0 10px 30px rgba(0, 0, 0, 0.1),
            inset 0 0 20px rgba(255, 255, 255, 0.5);
        }

        .soft-shadow {
          box-shadow:
            0 10px 40px rgba(0, 0, 0, 0.08),
            0 2px 8px rgba(0, 0, 0, 0.06);
        }

        .glass-pastel {
          background: rgba(255, 255, 255, 0.7);
          backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.8);
        }

        .sparkle {
          animation: sparkle 2s ease-in-out infinite;
        }

        @keyframes sparkle {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.2); }
        }
      `}</style>

      {/* Floating Bubbles */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            className="bubble absolute pulse-soft"
            style={{
              width: `${80 + i * 30}px`,
              height: `${80 + i * 30}px`,
              top: `${Math.random() * 100}%`,
              left: `${Math.random() * 100}%`,
              backgroundColor: ['#FFB5E8', '#B5DEFF', '#D4B5FF', '#FFCCB5'][i % 4],
              opacity: 0.3,
              animationDelay: `${i * 0.5}s`,
            }}
          />
        ))}
      </div>

      {/* Header - Soft and Welcoming */}
      <header className="relative px-8 py-16">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1 }}
            className="text-center"
          >
            <div className="inline-block mb-6">
              <div className="pastel-body text-sm font-semibold px-6 py-2 rounded-full bg-gradient-to-r from-pink-200 to-purple-200 text-purple-800">
                ✨ Welcome to the Future ✨
              </div>
            </div>

            <h1 className="pastel-display text-7xl mb-6 bg-gradient-to-r from-pink-400 via-purple-400 to-blue-400 bg-clip-text text-transparent">
              Prediction Markets
            </h1>

            <p className="pastel-body text-xl text-gray-600 max-w-2xl mx-auto mb-12">
              Where dreams meet data, and collective wisdom shapes tomorrow 🌈
            </p>

            {/* Stat Bubbles */}
            <div className="flex justify-center gap-6 flex-wrap">
              {[
                { label: 'Markets', value: '247', color: '#FFB5E8', emoji: '📊' },
                { label: 'Volume', value: '$2.4M', color: '#B5DEFF', emoji: '💫' },
                { label: 'Friends', value: '12.5K', color: '#D4B5FF', emoji: '🌟' },
              ].map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 200,
                    delay: idx * 0.1,
                  }}
                  className="glass-pastel soft-shadow rounded-[2rem] px-8 py-6 float-gentle"
                  style={{ animationDelay: `${idx * 0.5}s` }}
                >
                  <div className="text-4xl mb-2">{stat.emoji}</div>
                  <div className="pastel-display text-3xl mb-1" style={{ color: stat.color }}>
                    {stat.value}
                  </div>
                  <div className="pastel-body text-sm text-gray-600">{stat.label}</div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </header>

      {/* Markets - Soft Cards */}
      <main className="relative px-8 pb-24">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {markets.map((market, idx) => (
              <motion.div
                key={market.id}
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{
                  delay: idx * 0.15,
                  duration: 0.6,
                  type: "spring",
                }}
                className="group cursor-pointer"
              >
                <div
                  className="glass-pastel soft-shadow rounded-[3rem] p-8 hover:scale-105 transition-all duration-500 relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${market.color}20, ${market.color}10)`,
                  }}
                >
                  {/* Decorative Sparkles */}
                  <div
                    className="absolute top-4 right-4 text-4xl sparkle"
                    style={{ animationDelay: `${idx * 0.3}s` }}
                  >
                    ✨
                  </div>

                  {/* Icon Badge */}
                  <div className="mb-4">
                    <div
                      className="inline-flex items-center justify-center w-16 h-16 rounded-full text-3xl soft-shadow"
                      style={{ backgroundColor: market.color }}
                    >
                      {market.icon}
                    </div>
                  </div>

                  {/* Category Tag */}
                  <div className="pastel-body text-xs font-semibold mb-3">
                    <span
                      className="px-4 py-1 rounded-full"
                      style={{
                        backgroundColor: market.color,
                        color: '#fff',
                      }}
                    >
                      {market.category}
                    </span>
                  </div>

                  {/* Statement */}
                  <h3 className="pastel-display text-2xl mb-6 leading-tight text-gray-800">
                    {market.statement}
                  </h3>

                  {/* Stats Row */}
                  <div className="flex items-center gap-4 mb-6 pastel-body text-sm text-gray-600">
                    <div className="flex items-center gap-1">
                      <span>💰</span>
                      <span>${(market.volume / 1000).toFixed(0)}K</span>
                    </div>
                    <div className="w-1 h-1 rounded-full bg-gray-400" />
                    <div className="flex items-center gap-1">
                      <span>👥</span>
                      <span>{234 + idx * 50} traders</span>
                    </div>
                  </div>

                  {/* Probability Display */}
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-3">
                      <span className="pastel-body text-sm text-gray-600">
                        Confidence Level
                      </span>
                      <span className="pastel-display text-2xl" style={{ color: market.color }}>
                        {market.prob}%
                      </span>
                    </div>

                    {/* Soft Progress Bar */}
                    <div
                      className="h-3 rounded-full overflow-hidden"
                      style={{ backgroundColor: `${market.color}30` }}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${market.prob}%` }}
                        transition={{
                          delay: 0.5 + idx * 0.1,
                          duration: 1.5,
                          type: "spring",
                        }}
                        className="h-full rounded-full"
                        style={{
                          background: `linear-gradient(90deg, ${market.color}, ${market.color}dd)`,
                          boxShadow: `0 0 10px ${market.color}80`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    className="w-full pastel-display py-4 rounded-full text-white font-bold text-lg transition-all duration-300 hover:shadow-2xl hover:scale-105"
                    style={{
                      background: `linear-gradient(135deg, ${market.color}, ${market.color}dd)`,
                    }}
                  >
                    Trade Now ✨
                  </button>

                  {/* Decorative Elements */}
                  <div className="absolute bottom-4 left-4 text-2xl opacity-20">🌸</div>
                  <div className="absolute top-20 right-8 text-xl opacity-20">💫</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer - Soft and Friendly */}
      <footer className="text-center py-12 pastel-body">
        <div className="flex items-center justify-center gap-2 mb-3 text-2xl">
          <span>🌈</span>
          <span className="text-gray-600 text-sm">
            Built with love on Sui blockchain
          </span>
          <span>🌈</span>
        </div>
        <div className="text-gray-500 text-xs">
          Making predictions fun and beautiful since 2025 ✨
        </div>
      </footer>
    </div>
  );
}
