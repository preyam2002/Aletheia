"use client";

/**
 * VARIATION 4: MAXIMALIST/CHAOS
 * Dense information, vibrant colors, layered elements, sensory overload
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function MaximalistMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "Crypto", trend: "+12%", traders: 342 },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "Tech", trend: "-3%", traders: 567 },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "Finance", trend: "+8%", traders: 891 },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "Science", trend: "+5%", traders: 234 },
  ];

  const colors = ['#FF6B9D', '#C44569', '#FFA502', '#FF6348', '#8E44AD', '#3867D6', '#0FB9B1', '#F7B731'];

  return (
    <div className="min-h-screen bg-black relative overflow-hidden">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Passion+One:wght@400;700;900&family=Bebas+Neue&family=Righteous&display=swap');

        .maxi-display {
          font-family: 'Passion One', sans-serif;
          text-transform: uppercase;
        }

        .maxi-bebas {
          font-family: 'Bebas Neue', sans-serif;
          letter-spacing: 0.05em;
        }

        .maxi-right {
          font-family: 'Righteous', sans-serif;
        }

        .noise-bg {
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='3' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
          opacity: 0.05;
        }

        .glitch {
          animation: glitch 1s linear infinite;
        }

        @keyframes glitch {
          2%, 64% { transform: translate(2px,0) skew(0deg); }
          4%, 60% { transform: translate(-2px,0) skew(0deg); }
          62% { transform: translate(0,0) skew(5deg); }
        }

        .pulse-border {
          animation: pulse-border 2s ease-in-out infinite;
        }

        @keyframes pulse-border {
          0%, 100% { border-color: #FF6B9D; }
          25% { border-color: #FFA502; }
          50% { border-color: #3867D6; }
          75% { border-color: #0FB9B1; }
        }

        .rotate-bg {
          animation: rotate 20s linear infinite;
        }

        @keyframes rotate {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* Noise Background */}
      <div className="noise-bg fixed inset-0" />

      {/* Rotating Gradient Circles */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            className="absolute rotate-bg blur-3xl"
            style={{
              width: `${200 + i * 50}px`,
              height: `${200 + i * 50}px`,
              background: `radial-gradient(circle, ${colors[i]} 0%, transparent 70%)`,
              top: `${Math.random() * 100}%`,
              left: `${Math.random() * 100}%`,
              animationDelay: `${i * -2.5}s`,
            }}
          />
        ))}
      </div>

      {/* Header - Chaotic */}
      <div className="relative p-8 border-b-8 pulse-border">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <motion.h1
              className="maxi-display text-8xl leading-none mb-2"
              style={{
                background: 'linear-gradient(45deg, #FF6B9D, #FFA502, #3867D6, #0FB9B1)',
                backgroundSize: '400% 400%',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                animation: 'gradient 3s ease infinite',
              }}
              initial={{ opacity: 0, y: -50 }}
              animate={{ opacity: 1, y: 0 }}
            >
              PREDICTION
            </motion.h1>
            <h2 className="maxi-bebas text-6xl text-yellow-400 glitch">MARKETS</h2>
          </div>

          {/* Stats Cluster */}
          <div className="flex gap-3 flex-wrap">
            {[
              { label: 'MARKETS', value: '247', color: '#FF6B9D' },
              { label: 'VOLUME', value: '$2.4M', color: '#FFA502' },
              { label: 'USERS', value: '12.5K', color: '#3867D6' },
              { label: 'LIVE', value: '89', color: '#0FB9B1' },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: idx * 0.1, type: "spring" }}
                className="border-4 px-4 py-2 transform -rotate-2"
                style={{ borderColor: stat.color, backgroundColor: `${stat.color}20` }}
              >
                <div className="maxi-bebas text-3xl" style={{ color: stat.color }}>{stat.value}</div>
                <div className="text-xs text-white/80">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Ticker Tape */}
        <div className="mt-6 overflow-hidden border-y-2 border-yellow-400 bg-black/50 py-2">
          <motion.div
            className="maxi-bebas text-2xl text-yellow-400 whitespace-nowrap"
            animate={{ x: [0, -1000] }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          >
            🔥 TRENDING NOW • ETH MARKET +12% • AI PREDICTIONS HOT • LIVE TRADING • NEW MARKETS DAILY • TRENDING NOW • ETH MARKET +12% • AI PREDICTIONS HOT • LIVE TRADING •
          </motion.div>
        </div>
      </div>

      {/* Markets Grid - Chaotic Layout */}
      <div className="relative p-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {markets.map((market, idx) => (
            <motion.div
              key={market.id}
              initial={{ opacity: 0, scale: 0.8, rotate: -5 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ delay: idx * 0.15, type: "spring", stiffness: 100 }}
              className="group cursor-pointer"
            >
              <div
                className="relative p-6 border-8 transform transition-all duration-300 hover:scale-105 hover:-rotate-1"
                style={{
                  borderColor: colors[idx % colors.length],
                  backgroundColor: `${colors[idx % colors.length]}15`,
                  boxShadow: `0 0 40px ${colors[idx % colors.length]}40`,
                }}
              >
                {/* Corner Decorations */}
                <div className="absolute -top-4 -left-4 w-8 h-8 rounded-full" style={{ backgroundColor: colors[idx % colors.length] }} />
                <div className="absolute -top-4 -right-4 w-8 h-8 rounded-full" style={{ backgroundColor: colors[(idx + 1) % colors.length] }} />
                <div className="absolute -bottom-4 -left-4 w-8 h-8 rounded-full" style={{ backgroundColor: colors[(idx + 2) % colors.length] }} />
                <div className="absolute -bottom-4 -right-4 w-8 h-8 rounded-full" style={{ backgroundColor: colors[(idx + 3) % colors.length] }} />

                {/* Header Tags */}
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <span
                    className="maxi-bebas px-3 py-1 text-black font-bold text-sm"
                    style={{ backgroundColor: colors[idx % colors.length] }}
                  >
                    {market.category}
                  </span>
                  <span className="px-2 py-1 border-2 border-white text-white text-xs maxi-right">
                    ID: {String(market.id).padStart(4, '0')}
                  </span>
                  <span
                    className="px-2 py-1 text-xs font-bold"
                    style={{
                      color: market.trend.startsWith('+') ? '#0FB9B1' : '#FF6348',
                      border: `2px solid ${market.trend.startsWith('+') ? '#0FB9B1' : '#FF6348'}`,
                    }}
                  >
                    {market.trend}
                  </span>
                  <span className="px-2 py-1 border-2 border-yellow-400 text-yellow-400 text-xs">
                    👥 {market.traders}
                  </span>
                </div>

                {/* Statement */}
                <h3 className="maxi-display text-3xl text-white mb-4 leading-tight">
                  {market.statement}
                </h3>

                {/* Info Grid */}
                <div className="grid grid-cols-3 gap-2 mb-4">
                  <div className="border-2 border-white/30 p-2 bg-black/50">
                    <div className="text-xs text-white/60">PROBABILITY</div>
                    <div className="maxi-bebas text-2xl" style={{ color: colors[idx % colors.length] }}>
                      {market.prob}%
                    </div>
                  </div>
                  <div className="border-2 border-white/30 p-2 bg-black/50">
                    <div className="text-xs text-white/60">VOLUME</div>
                    <div className="maxi-bebas text-2xl text-yellow-400">
                      ${(market.volume / 1000).toFixed(0)}K
                    </div>
                  </div>
                  <div className="border-2 border-white/30 p-2 bg-black/50">
                    <div className="text-xs text-white/60">LIQUIDITY</div>
                    <div className="maxi-bebas text-2xl text-green-400">
                      HIGH
                    </div>
                  </div>
                </div>

                {/* Probability Bar - Multi-segment */}
                <div className="h-4 bg-black border-2 border-white mb-4 relative overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${market.prob}%` }}
                    transition={{ delay: 0.5 + idx * 0.1, duration: 1 }}
                    className="h-full"
                    style={{
                      background: `linear-gradient(90deg, ${colors[idx % colors.length]}, ${colors[(idx + 1) % colors.length]})`,
                    }}
                  />
                  {/* Animated Stripes */}
                  <motion.div
                    className="absolute inset-0 opacity-30"
                    style={{
                      backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, white 10px, white 20px)',
                    }}
                    animate={{ x: [0, 40] }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2">
                  <button
                    className="maxi-bebas flex-1 px-4 py-3 text-black font-bold text-lg border-4 border-black transition-all hover:scale-105"
                    style={{ backgroundColor: colors[idx % colors.length] }}
                  >
                    🚀 TRADE NOW
                  </button>
                  <button
                    className="px-4 py-3 border-4 text-white font-bold hover:bg-white hover:text-black transition-all"
                    style={{ borderColor: colors[idx % colors.length] }}
                  >
                    📊
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Footer Banner */}
      <div className="relative mt-12 border-t-8 border-yellow-400 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 p-6">
        <div className="maxi-bebas text-center text-4xl text-white">
          ⚡ POWERED BY SUI BLOCKCHAIN ⚡ DECENTRALIZED ⚡ TRUSTLESS ⚡ TRANSPARENT ⚡
        </div>
      </div>
    </div>
  );
}
