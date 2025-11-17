"use client";

/**
 * VARIATION 5: RETRO-FUTURISTIC/CYBERPUNK
 * Neon colors, terminal aesthetic, glitch effects, digital dystopia
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function CyberpunkMarkets() {
  const markets = [
    { id: 1, statement: "Ethereum reaches $5,000 by end of 2025", prob: 73, volume: 45000, category: "CRYPTO", status: "ACTIVE" },
    { id: 2, statement: "AI passes Turing test in 2025", prob: 42, volume: 32000, category: "TECH", status: "ACTIVE" },
    { id: 3, statement: "US recession hits in Q1 2025", prob: 58, volume: 89000, category: "FINANCE", status: "HOT" },
    { id: 4, statement: "SpaceX lands on Mars by 2026", prob: 28, volume: 67000, category: "SCIENCE", status: "ACTIVE" },
  ];

  return (
    <div className="min-h-screen bg-black text-cyan-400">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&family=Audiowide&display=swap');

        .cyber-title {
          font-family: 'Orbitron', sans-serif;
          font-weight: 900;
          text-transform: uppercase;
        }

        .cyber-mono {
          font-family: 'Share Tech Mono', monospace;
        }

        .cyber-audio {
          font-family: 'Audiowide', sans-serif;
        }

        .scanline {
          position: relative;
          overflow: hidden;
        }

        .scanline::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: repeating-linear-gradient(
            0deg,
            rgba(0, 255, 255, 0.03) 0px,
            rgba(0, 255, 255, 0.03) 1px,
            transparent 1px,
            transparent 2px
          );
          pointer-events: none;
          z-index: 10;
        }

        .scanline::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 20px;
          background: linear-gradient(to bottom, rgba(0, 255, 255, 0.3), transparent);
          animation: scan 4s linear infinite;
          pointer-events: none;
          z-index: 11;
        }

        @keyframes scan {
          0% { transform: translateY(0); }
          100% { transform: translateY(100vh); }
        }

        .neon-text {
          text-shadow:
            0 0 5px #00ffff,
            0 0 10px #00ffff,
            0 0 20px #00ffff,
            0 0 40px #00ffff;
        }

        .neon-pink {
          text-shadow:
            0 0 5px #ff00ff,
            0 0 10px #ff00ff,
            0 0 20px #ff00ff;
        }

        .neon-border {
          box-shadow:
            0 0 5px #00ffff,
            0 0 10px #00ffff,
            inset 0 0 5px #00ffff;
          border: 2px solid #00ffff;
        }

        .neon-border-pink {
          box-shadow:
            0 0 5px #ff00ff,
            0 0 10px #ff00ff,
            inset 0 0 5px #ff00ff;
          border: 2px solid #ff00ff;
        }

        .glitch-text {
          animation: glitch-text 2s infinite;
        }

        @keyframes glitch-text {
          0% { text-shadow: 0.05em 0 0 #ff00ff, -0.05em -0.025em 0 #00ffff; }
          14% { text-shadow: 0.05em 0 0 #ff00ff, -0.05em -0.025em 0 #00ffff; }
          15% { text-shadow: -0.05em -0.025em 0 #ff00ff, 0.05em 0.025em 0 #00ffff; }
          49% { text-shadow: -0.05em -0.025em 0 #ff00ff, 0.05em 0.025em 0 #00ffff; }
          50% { text-shadow: 0.025em 0.05em 0 #ff00ff, 0.05em 0 0 #00ffff; }
          99% { text-shadow: 0.025em 0.05em 0 #ff00ff, 0.05em 0 0 #00ffff; }
          100% { text-shadow: -0.025em 0 0 #ff00ff, -0.025em -0.025em 0 #00ffff; }
        }

        .terminal-cursor {
          animation: blink 1s step-end infinite;
        }

        @keyframes blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0; }
        }

        .grid-bg {
          background-image:
            linear-gradient(rgba(0, 255, 255, 0.1) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0, 255, 255, 0.1) 1px, transparent 1px);
          background-size: 50px 50px;
          animation: grid-scroll 20s linear infinite;
        }

        @keyframes grid-scroll {
          0% { background-position: 0 0; }
          100% { background-position: 50px 50px; }
        }
      `}</style>

      <div className="scanline min-h-screen">
        {/* Grid Background */}
        <div className="grid-bg fixed inset-0 opacity-30" />

        {/* Header - Terminal Style */}
        <div className="relative border-b-2 border-cyan-400 p-6 bg-black/80">
          <div className="cyber-mono text-sm text-cyan-400/60 mb-4">
            $ ssh user@aletheia-prediction-markets.sui
          </div>

          <div className="flex items-start justify-between flex-wrap gap-6">
            <div>
              <motion.h1
                className="cyber-title text-7xl neon-text mb-2"
                initial={{ opacity: 0, x: -50 }}
                animate={{ opacity: 1, x: 0 }}
              >
                PREDICTION_
              </motion.h1>
              <h2 className="cyber-audio text-5xl neon-pink glitch-text">
                MARKETS.EXE
              </h2>
            </div>

            {/* System Stats */}
            <div className="cyber-mono text-sm space-y-1">
              <div className="flex gap-8">
                <div>
                  <span className="text-cyan-400/60">&gt; UPTIME:</span>{" "}
                  <span className="text-cyan-400">99.9%</span>
                </div>
                <div>
                  <span className="text-cyan-400/60">&gt; MARKETS:</span>{" "}
                  <span className="text-cyan-400">247</span>
                </div>
              </div>
              <div className="flex gap-8">
                <div>
                  <span className="text-cyan-400/60">&gt; VOLUME:</span>{" "}
                  <span className="text-green-400">$2,400,000</span>
                </div>
                <div>
                  <span className="text-cyan-400/60">&gt; USERS:</span>{" "}
                  <span className="text-cyan-400">12,500</span>
                </div>
              </div>
              <div>
                <span className="text-cyan-400/60">&gt; STATUS:</span>{" "}
                <span className="text-green-400 terminal-cursor">ONLINE_</span>
              </div>
            </div>
          </div>

          {/* Loading Bar */}
          <div className="mt-6 h-1 bg-cyan-950">
            <motion.div
              className="h-full bg-gradient-to-r from-cyan-400 via-pink-500 to-cyan-400"
              initial={{ width: 0 }}
              animate={{ width: "100%" }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          </div>
        </div>

        {/* Command Prompt */}
        <div className="cyber-mono text-sm text-green-400 p-6 bg-black/50 border-b border-cyan-400/30">
          <span className="text-cyan-400">user@aletheia:~$</span> ls -la /markets/active
        </div>

        {/* Markets List - Terminal Output */}
        <div className="relative p-6 space-y-4">
          {markets.map((market, idx) => (
            <motion.div
              key={market.id}
              initial={{ opacity: 0, x: -100 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.2, duration: 0.5 }}
              className="group cursor-pointer"
            >
              <div className="neon-border bg-black/80 p-6 hover:bg-cyan-950/20 transition-all">
                {/* Terminal Header */}
                <div className="cyber-mono text-xs flex items-center gap-4 mb-4 text-cyan-400/60">
                  <span>[{new Date().toISOString().split('T')[0]}]</span>
                  <span>PID: {String(market.id).padStart(5, '0')}</span>
                  <span className="text-green-400">[{market.status}]</span>
                  <span className="neon-border-pink px-2 py-1 text-pink-400">
                    {market.category}
                  </span>
                </div>

                {/* Market Statement */}
                <h3 className="cyber-audio text-2xl text-white mb-4 leading-tight group-hover:neon-text transition-all">
                  {market.statement}
                </h3>

                {/* Data Grid */}
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="border border-cyan-400/30 p-3 bg-cyan-950/20">
                    <div className="cyber-mono text-xs text-cyan-400/60 mb-1">PROBABILITY</div>
                    <div className="cyber-title text-3xl text-cyan-400 neon-text">
                      {market.prob}<span className="text-lg">%</span>
                    </div>
                  </div>

                  <div className="border border-pink-400/30 p-3 bg-pink-950/20">
                    <div className="cyber-mono text-xs text-pink-400/60 mb-1">VOLUME</div>
                    <div className="cyber-title text-3xl text-pink-400 neon-pink">
                      ${(market.volume / 1000).toFixed(0)}K
                    </div>
                  </div>

                  <div className="border border-green-400/30 p-3 bg-green-950/20">
                    <div className="cyber-mono text-xs text-green-400/60 mb-1">ACCURACY</div>
                    <div className="cyber-title text-3xl text-green-400">
                      {85 + idx * 3}%
                    </div>
                  </div>

                  <div className="border border-yellow-400/30 p-3 bg-yellow-950/20">
                    <div className="cyber-mono text-xs text-yellow-400/60 mb-1">TRADERS</div>
                    <div className="cyber-title text-3xl text-yellow-400">
                      {234 + idx * 100}
                    </div>
                  </div>
                </div>

                {/* Progress Bar - ASCII Style */}
                <div className="mb-4">
                  <div className="cyber-mono text-xs text-cyan-400/60 mb-1">
                    PREDICTION_CONFIDENCE: {market.prob}%
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-6 bg-black border border-cyan-400 relative overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${market.prob}%` }}
                        transition={{ delay: 0.5 + idx * 0.1, duration: 1 }}
                        className="h-full bg-gradient-to-r from-cyan-400 to-pink-500"
                        style={{
                          boxShadow: `0 0 10px ${market.prob > 50 ? '#00ffff' : '#ff00ff'}`,
                        }}
                      />
                      {/* ASCII Fill */}
                      <div className="absolute inset-0 flex items-center px-1 cyber-mono text-xs text-white mix-blend-difference">
                        {Array(Math.floor(market.prob / 5)).fill('█').join('')}
                      </div>
                    </div>
                    <span className="cyber-mono text-cyan-400 text-sm">[{market.prob}%]</span>
                  </div>
                </div>

                {/* Action Buttons - Terminal Style */}
                <div className="flex gap-3">
                  <button className="cyber-mono flex-1 px-6 py-3 neon-border bg-black text-cyan-400 hover:bg-cyan-400 hover:text-black transition-all font-bold">
                    &gt; EXECUTE_TRADE()
                  </button>
                  <button className="cyber-mono px-6 py-3 neon-border-pink bg-black text-pink-400 hover:bg-pink-400 hover:text-black transition-all font-bold">
                    &gt; VIEW_DATA()
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Footer - System Info */}
        <div className="border-t-2 border-cyan-400 p-6 bg-black/80 cyber-mono text-xs text-cyan-400/60">
          <div className="flex justify-between items-center">
            <div>
              &copy; 2025 ALETHEIA_SYSTEMS // POWERED_BY_SUI_BLOCKCHAIN
            </div>
            <div className="flex gap-6">
              <span>LATENCY: <span className="text-green-400">12ms</span></span>
              <span>NETWORK: <span className="text-green-400">MAINNET</span></span>
              <span>SECURITY: <span className="text-green-400">ENCRYPTED</span></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
