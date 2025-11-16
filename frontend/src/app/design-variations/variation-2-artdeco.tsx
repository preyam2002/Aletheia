"use client";

/**
 * VARIATION 2: ART DECO/GEOMETRIC
 * Gold accents, geometric patterns, elegant, luxurious
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function ArtDecoMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "Cryptocurrency" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "Technology" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "Finance" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "Science" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700;900&family=Cormorant+Garamond:wght@300;400;600&display=swap');

        .deco-title {
          font-family: 'Playfair Display', serif;
          font-weight: 900;
        }

        .deco-body {
          font-family: 'Cormorant Garamond', serif;
        }

        .gold-shimmer {
          background: linear-gradient(135deg, #d4af37 0%, #f9f295 25%, #d4af37 50%, #aa771c 75%, #d4af37 100%);
          background-size: 400% 400%;
          animation: shimmer 3s ease infinite;
        }

        @keyframes shimmer {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }

        .deco-pattern {
          background-image:
            linear-gradient(45deg, rgba(212, 175, 55, 0.1) 25%, transparent 25%),
            linear-gradient(-45deg, rgba(212, 175, 55, 0.1) 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, rgba(212, 175, 55, 0.1) 75%),
            linear-gradient(-45deg, transparent 75%, rgba(212, 175, 55, 0.1) 75%);
          background-size: 40px 40px;
          background-position: 0 0, 0 20px, 20px -20px, -20px 0px;
        }

        .geometric-border {
          clip-path: polygon(
            0 20px, 20px 0, calc(100% - 20px) 0, 100% 20px,
            100% calc(100% - 20px), calc(100% - 20px) 100%, 20px 100%, 0 calc(100% - 20px)
          );
        }
      `}</style>

      {/* Ornate Header */}
      <div className="relative overflow-hidden">
        <div className="deco-pattern absolute inset-0 opacity-30" />
        <div className="relative p-12 text-center">
          {/* Gold Geometric Ornament */}
          <div className="flex justify-center mb-6">
            <svg width="200" height="60" viewBox="0 0 200 60">
              <path d="M0,30 L40,0 L60,20 L100,30 L60,40 L40,60 L0,30 Z" fill="url(#goldGradient)" opacity="0.8"/>
              <path d="M200,30 L160,0 L140,20 L100,30 L140,40 L160,60 L200,30 Z" fill="url(#goldGradient)" opacity="0.8"/>
              <circle cx="100" cy="30" r="8" fill="#d4af37"/>
              <defs>
                <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f9f295" />
                  <stop offset="50%" stopColor="#d4af37" />
                  <stop offset="100%" stopColor="#aa771c" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          <h1 className="deco-title text-7xl mb-4 bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-transparent">
            Prediction Markets
          </h1>
          <p className="deco-body text-xl text-amber-100/60 tracking-widest uppercase">
            Where Fortune Meets Foresight
          </p>

          {/* Stats Bar */}
          <div className="mt-8 flex justify-center gap-12 deco-body text-sm">
            <div>
              <div className="text-amber-400 text-2xl font-semibold">247</div>
              <div className="text-amber-100/50 tracking-wider">ACTIVE MARKETS</div>
            </div>
            <div className="w-px bg-amber-400/30" />
            <div>
              <div className="text-amber-400 text-2xl font-semibold">$2.4M</div>
              <div className="text-amber-100/50 tracking-wider">TOTAL VOLUME</div>
            </div>
            <div className="w-px bg-amber-400/30" />
            <div>
              <div className="text-amber-400 text-2xl font-semibold">12.5K</div>
              <div className="text-amber-100/50 tracking-wider">PARTICIPANTS</div>
            </div>
          </div>
        </div>
      </div>

      {/* Markets */}
      <div className="max-w-6xl mx-auto p-12 space-y-6">
        {markets.map((market, idx) => (
          <motion.div
            key={market.id}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.15, duration: 0.8 }}
            className="relative group cursor-pointer"
          >
            {/* Card */}
            <div className="geometric-border relative bg-gradient-to-br from-slate-800/90 to-slate-900/90 backdrop-blur-sm
              border-2 border-amber-400/30 p-8 hover:border-amber-400/60 transition-all duration-500">

              {/* Corner Ornaments */}
              <div className="absolute top-0 left-0 w-12 h-12 border-t-2 border-l-2 border-amber-400/50" />
              <div className="absolute top-0 right-0 w-12 h-12 border-t-2 border-r-2 border-amber-400/50" />
              <div className="absolute bottom-0 left-0 w-12 h-12 border-b-2 border-l-2 border-amber-400/50" />
              <div className="absolute bottom-0 right-0 w-12 h-12 border-b-2 border-r-2 border-amber-400/50" />

              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="deco-body text-xs tracking-widest text-amber-400/60 uppercase">
                      {market.category}
                    </span>
                    <div className="w-px h-3 bg-amber-400/30" />
                    <span className="deco-body text-xs text-amber-100/40">
                      Vol: ${(market.volume / 1000).toFixed(0)}K
                    </span>
                  </div>

                  <h3 className="deco-title text-3xl text-amber-50 mb-4 leading-tight">
                    {market.statement}
                  </h3>

                  <button className="deco-body px-8 py-3 bg-gradient-to-r from-amber-600 to-amber-500
                    text-slate-900 font-semibold tracking-wider uppercase text-sm
                    hover:from-amber-500 hover:to-amber-400 transition-all duration-300
                    shadow-lg shadow-amber-500/20 hover:shadow-amber-400/40">
                    Place Your Wager
                  </button>
                </div>

                {/* Probability Display */}
                <div className="ml-8 text-right">
                  <div className="deco-body text-xs tracking-widest text-amber-400/60 mb-2 uppercase">
                    Likelihood
                  </div>
                  <div className="relative inline-block">
                    <div className="deco-title text-8xl gold-shimmer bg-clip-text text-transparent">
                      {market.prob}%
                    </div>

                    {/* Decorative Circle */}
                    <svg className="absolute -inset-4 -z-10" viewBox="0 0 200 200">
                      <circle cx="100" cy="100" r="90" fill="none"
                        stroke="url(#goldGradient)" strokeWidth="2" opacity="0.3"
                        strokeDasharray="565" strokeDashoffset={565 * (1 - market.prob / 100)} />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Footer Ornament */}
      <div className="flex justify-center py-12">
        <svg width="300" height="40" viewBox="0 0 300 40">
          <path d="M0,20 L50,20 L60,10 L90,20 L120,10 L150,20 L180,10 L210,20 L240,10 L250,20 L300,20"
            stroke="#d4af37" strokeWidth="2" fill="none" opacity="0.5"/>
        </svg>
      </div>
    </div>
  );
}
