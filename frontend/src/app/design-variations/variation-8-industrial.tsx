"use client";

/**
 * VARIATION 8: INDUSTRIAL/UTILITARIAN
 * Metal textures, blueprint aesthetic, functional design, warehouse style
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function IndustrialMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "CRYPTO", sector: "A", floor: "3" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "TECH", sector: "B", floor: "2" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "FINANCE", sector: "C", floor: "1" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "SCIENCE", sector: "D", floor: "4" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-800 via-gray-700 to-gray-900">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@300;400;600;700&family=Saira+Condensed:wght@400;600;700&display=swap');

        .industrial-title {
          font-family: 'Rajdhani', sans-serif;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.1em;
        }

        .industrial-body {
          font-family: 'Saira Condensed', sans-serif;
        }

        .blueprint-bg {
          background-color: #1a2332;
          background-image:
            linear-gradient(rgba(99, 179, 237, 0.1) 1px, transparent 1px),
            linear-gradient(90deg, rgba(99, 179, 237, 0.1) 1px, transparent 1px);
          background-size: 20px 20px;
        }

        .metal-texture {
          background: linear-gradient(
            180deg,
            rgba(156, 163, 175, 1) 0%,
            rgba(107, 114, 128, 1) 50%,
            rgba(75, 85, 99, 1) 100%
          );
          position: relative;
        }

        .metal-texture::before {
          content: '';
          position: absolute;
          inset: 0;
          background-image:
            repeating-linear-gradient(
              90deg,
              transparent,
              transparent 2px,
              rgba(0, 0, 0, 0.1) 2px,
              rgba(0, 0, 0, 0.1) 4px
            );
          opacity: 0.5;
        }

        .rivet {
          width: 8px;
          height: 8px;
          background: radial-gradient(circle, #9ca3af 40%, #4b5563 100%);
          border-radius: 50%;
          box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.5);
        }

        .hazard-stripes {
          background: repeating-linear-gradient(
            45deg,
            #fbbf24,
            #fbbf24 20px,
            #1f2937 20px,
            #1f2937 40px
          );
        }

        .industrial-shadow {
          box-shadow:
            0 0 0 2px #4b5563,
            0 0 0 4px #1f2937,
            0 10px 30px rgba(0, 0, 0, 0.5);
        }
      `}</style>

      {/* Header - Industrial Panel */}
      <header className="metal-texture border-b-4 border-yellow-500 relative">
        {/* Rivets */}
        <div className="absolute top-2 left-2 rivet" />
        <div className="absolute top-2 right-2 rivet" />
        <div className="absolute bottom-2 left-2 rivet" />
        <div className="absolute bottom-2 right-2 rivet" />

        <div className="max-w-7xl mx-auto px-8 py-8 relative z-10">
          <div className="flex items-start justify-between">
            <div>
              <div className="industrial-body text-xs text-gray-400 mb-2">
                FACILITY: ALETHEIA_MARKETS_01
              </div>
              <h1 className="industrial-title text-6xl text-white mb-2">
                PREDICTION MARKETS
              </h1>
              <div className="industrial-body text-sm text-yellow-500">
                ⚠ OPERATIONAL STATUS: ACTIVE
              </div>
            </div>

            {/* Control Panel */}
            <div className="bg-gray-900 border-2 border-gray-600 p-4">
              <div className="industrial-body text-xs text-yellow-500 mb-3">
                SYSTEM METRICS
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="border border-gray-700 p-2 bg-gray-800">
                  <div className="text-gray-500">UNITS</div>
                  <div className="text-white font-bold text-lg">247</div>
                </div>
                <div className="border border-gray-700 p-2 bg-gray-800">
                  <div className="text-gray-500">VOLUME</div>
                  <div className="text-green-400 font-bold text-lg">$2.4M</div>
                </div>
                <div className="border border-gray-700 p-2 bg-gray-800">
                  <div className="text-gray-500">OPERATORS</div>
                  <div className="text-white font-bold text-lg">12.5K</div>
                </div>
                <div className="border border-gray-700 p-2 bg-gray-800">
                  <div className="text-gray-500">STATUS</div>
                  <div className="text-green-400 font-bold text-lg">●</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Warning Stripe */}
      <div className="hazard-stripes h-3" />

      {/* Main Content - Blueprint Style */}
      <main className="blueprint-bg py-12">
        <div className="max-w-7xl mx-auto px-8">
          <div className="industrial-body text-xs text-blue-400 mb-6 flex items-center gap-3">
            <span>SECTOR: ALL</span>
            <span>|</span>
            <span>CLEARANCE: PUBLIC</span>
            <span>|</span>
            <span>TIMESTAMP: {new Date().toISOString()}</span>
          </div>

          <div className="space-y-6">
            {markets.map((market, idx) => (
              <motion.div
                key={market.id}
                initial={{ opacity: 0, x: -50 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.15, duration: 0.6 }}
                className="group cursor-pointer"
              >
                <div className="bg-gray-800/90 border-2 border-gray-600 industrial-shadow hover:border-yellow-500 transition-all relative">
                  {/* Corner Rivets */}
                  <div className="absolute -top-1 -left-1 rivet" />
                  <div className="absolute -top-1 -right-1 rivet" />
                  <div className="absolute -bottom-1 -left-1 rivet" />
                  <div className="absolute -bottom-1 -right-1 rivet" />

                  <div className="p-6">
                    {/* Header Bar */}
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-700">
                      <div className="flex items-center gap-4">
                        <div className="bg-yellow-500 text-black px-3 py-1 industrial-title text-sm">
                          {market.category}
                        </div>
                        <div className="industrial-body text-xs text-gray-400 flex items-center gap-3">
                          <span>UNIT-ID: {String(market.id).padStart(6, '0')}</span>
                          <span>SECTOR: {market.sector}</span>
                          <span>FLOOR: {market.floor}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
                        <span className="industrial-body text-xs text-green-500">ACTIVE</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-6">
                      {/* Left: Statement */}
                      <div className="col-span-7">
                        <h3 className="industrial-title text-2xl text-white mb-4 leading-tight">
                          {market.statement}
                        </h3>

                        {/* Specifications */}
                        <div className="bg-gray-900/50 border border-gray-700 p-4">
                          <div className="industrial-body text-xs text-gray-500 mb-2">
                            SPECIFICATIONS
                          </div>
                          <div className="grid grid-cols-3 gap-3 text-xs">
                            <div>
                              <div className="text-gray-500">VOLUME</div>
                              <div className="text-white font-bold">
                                ${(market.volume / 1000).toFixed(0)}K
                              </div>
                            </div>
                            <div>
                              <div className="text-gray-500">CONFIDENCE</div>
                              <div className="text-white font-bold">{market.prob}%</div>
                            </div>
                            <div>
                              <div className="text-gray-500">GRADE</div>
                              <div className="text-yellow-500 font-bold">
                                {market.prob > 60 ? 'A' : market.prob > 40 ? 'B' : 'C'}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Action Panel */}
                        <div className="mt-4 flex gap-2">
                          <button className="industrial-title flex-1 bg-yellow-500 text-black px-6 py-3 text-sm hover:bg-yellow-400 transition-colors">
                            [EXECUTE_TRADE]
                          </button>
                          <button className="industrial-title border-2 border-gray-600 text-gray-300 px-6 py-3 text-sm hover:border-yellow-500 hover:text-yellow-500 transition-colors">
                            [ANALYZE]
                          </button>
                        </div>
                      </div>

                      {/* Right: Probability Gauge */}
                      <div className="col-span-5 flex flex-col items-center justify-center">
                        <div className="relative">
                          {/* Gauge Background */}
                          <div className="w-48 h-48 rounded-full border-8 border-gray-700 bg-gray-900 relative flex items-center justify-center">
                            {/* Probability Display */}
                            <div className="text-center">
                              <div className="industrial-title text-6xl text-yellow-500">
                                {market.prob}
                              </div>
                              <div className="industrial-body text-sm text-gray-400">
                                PERCENT
                              </div>
                            </div>

                            {/* Gauge Arc */}
                            <svg className="absolute inset-0 w-full h-full -rotate-90">
                              <circle
                                cx="96"
                                cy="96"
                                r="88"
                                fill="none"
                                stroke="#1f2937"
                                strokeWidth="8"
                              />
                              <motion.circle
                                cx="96"
                                cy="96"
                                r="88"
                                fill="none"
                                stroke="#eab308"
                                strokeWidth="8"
                                strokeDasharray={`${2 * Math.PI * 88}`}
                                initial={{ strokeDashoffset: 2 * Math.PI * 88 }}
                                animate={{
                                  strokeDashoffset: 2 * Math.PI * 88 * (1 - market.prob / 100),
                                }}
                                transition={{ duration: 1.5, delay: idx * 0.2 }}
                              />
                            </svg>
                          </div>

                          {/* Corner Markers */}
                          <div className="absolute -top-2 -left-2 w-4 h-4 border-l-2 border-t-2 border-yellow-500" />
                          <div className="absolute -top-2 -right-2 w-4 h-4 border-r-2 border-t-2 border-yellow-500" />
                          <div className="absolute -bottom-2 -left-2 w-4 h-4 border-l-2 border-b-2 border-yellow-500" />
                          <div className="absolute -bottom-2 -right-2 w-4 h-4 border-r-2 border-b-2 border-yellow-500" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </main>

      {/* Warning Stripe */}
      <div className="hazard-stripes h-3" />

      {/* Footer - Safety Notice */}
      <footer className="metal-texture border-t-4 border-yellow-500 relative">
        <div className="absolute top-2 left-2 rivet" />
        <div className="absolute top-2 right-2 rivet" />

        <div className="max-w-7xl mx-auto px-8 py-6 relative z-10">
          <div className="flex items-center justify-between industrial-body text-xs text-gray-400">
            <div>
              ⚠ SAFETY NOTICE: TRADING INVOLVES RISK • OPERATE WITH CAUTION
            </div>
            <div>
              POWERED BY: SUI_BLOCKCHAIN_NETWORK
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
