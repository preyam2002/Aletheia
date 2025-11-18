"use client";

/**
 * VARIATION 7: EDITORIAL/MAGAZINE
 * Bold headlines, multi-column layouts, photo-like compositions, newspaper style
 */

import { useState } from "react";
import { motion } from "framer-motion";

export default function EditorialMarkets() {
  const markets = [
    {
      id: 1,
      statement: "Ethereum reaches $5,000 by end of 2025",
      prob: 73,
      volume: 45000,
      category: "Cryptocurrency",
      excerpt: "Market analysts predict significant growth in Ethereum's value as institutional adoption accelerates and network upgrades continue to improve scalability.",
      featured: true,
    },
    {
      id: 2,
      statement: "AI passes Turing test in 2025",
      prob: 42,
      volume: 32000,
      category: "Technology",
      excerpt: "Recent breakthroughs in language models and reasoning capabilities suggest we may be approaching a watershed moment in artificial intelligence.",
      featured: false,
    },
    {
      id: 3,
      statement: "US recession hits in Q1 2025",
      prob: 58,
      volume: 89000,
      category: "Finance",
      excerpt: "Economic indicators point to potential downturn as interest rates remain elevated and consumer spending shows signs of weakening.",
      featured: false,
    },
    {
      id: 4,
      statement: "SpaceX lands on Mars by 2026",
      prob: 28,
      volume: 67000,
      category: "Science",
      excerpt: "While ambitious, SpaceX's rapid development of Starship technology brings the possibility of Mars missions within the realm of possibility.",
      featured: false,
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@300;400;700;900&family=Lato:wght@300;400;700&display=swap');

        .editorial-display {
          font-family: 'Merriweather', serif;
          font-weight: 900;
        }

        .editorial-body {
          font-family: 'Lato', sans-serif;
        }

        .editorial-drop-cap::first-letter {
          float: left;
          font-size: 4em;
          line-height: 0.8;
          margin-right: 0.1em;
          font-weight: 900;
        }

        .editorial-column-2 {
          column-count: 2;
          column-gap: 2rem;
        }

        .vertical-text {
          writing-mode: vertical-rl;
          text-orientation: mixed;
        }
      `}</style>

      {/* Masthead */}
      <header className="border-b-4 border-black bg-white">
        <div className="max-w-7xl mx-auto px-8 py-6">
          <div className="flex items-center justify-between mb-4">
            <div className="editorial-body text-xs uppercase tracking-widest">
              Vol. 247 • No. 12.5K
            </div>
            <div className="editorial-body text-xs">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </div>
          </div>

          <div className="text-center">
            <h1 className="editorial-display text-7xl mb-2">
              THE ALETHEIA
            </h1>
            <div className="editorial-body text-sm italic text-gray-600">
              &quot;All the Truth That&apos;s Fit to Predict&quot;
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-300">
            <div className="editorial-body text-xs uppercase tracking-wider">
              Prediction Markets
            </div>
            <div className="editorial-body text-xs font-bold">
              $2.4M Daily Volume
            </div>
          </div>
        </div>
      </header>

      {/* Featured Market - Above the Fold */}
      <section className="bg-white border-b-2 border-black">
        <div className="max-w-7xl mx-auto px-8 py-12">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8 }}
            className="grid grid-cols-12 gap-8"
          >
            {/* Main Story */}
            <div className="col-span-8 border-r-2 border-gray-300 pr-8">
              <div className="editorial-body text-xs uppercase tracking-widest text-red-600 mb-4">
                ★ Featured Market
              </div>

              <h2 className="editorial-display text-6xl leading-tight mb-6">
                {markets[0].statement}
              </h2>

              <div className="flex items-center gap-6 mb-6 editorial-body text-sm">
                <span className="text-gray-600">
                  By The Crowd • {markets[0].category}
                </span>
                <span className="text-gray-400">
                  Vol. ${(markets[0].volume / 1000).toFixed(0)}K
                </span>
              </div>

              <div className="editorial-body text-lg leading-relaxed editorial-column-2 mb-8">
                <p className="mb-4">
                  {markets[0].excerpt}
                </p>
                <p className="text-gray-700">
                  The collective probability assessment stands at {markets[0].prob}%,
                  reflecting sustained confidence among traders and analysts. This
                  market has seen significant activity with over ${(markets[0].volume / 1000).toFixed(0)}K
                  in trading volume.
                </p>
              </div>

              <div className="border-t border-gray-300 pt-4">
                <button className="editorial-body bg-black text-white px-8 py-3 text-sm uppercase tracking-wider hover:bg-gray-800 transition-colors">
                  Trade This Market
                </button>
              </div>
            </div>

            {/* Sidebar - Probability Box */}
            <div className="col-span-4 pl-8">
              <div className="border-4 border-black p-6 bg-gray-100 mb-6">
                <div className="editorial-body text-xs uppercase tracking-wider mb-3">
                  Current Probability
                </div>
                <div className="editorial-display text-8xl leading-none mb-2">
                  {markets[0].prob}
                </div>
                <div className="editorial-body text-2xl text-gray-600">
                  percent
                </div>

                <div className="mt-6 h-3 bg-white border-2 border-black">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${markets[0].prob}%` }}
                    transition={{ duration: 1.5, delay: 0.5 }}
                    className="h-full bg-black"
                  />
                </div>
              </div>

              {/* Quick Stats */}
              <div className="border-t border-b border-gray-300 py-4">
                <div className="editorial-body text-xs uppercase tracking-wider text-gray-500 mb-3">
                  Market Metrics
                </div>
                <div className="space-y-2 editorial-body text-sm">
                  <div className="flex justify-between">
                    <span>24h Change</span>
                    <span className="font-bold text-green-600">+12%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Traders</span>
                    <span className="font-bold">342</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Liquidity</span>
                    <span className="font-bold">High</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Additional Markets - Grid Layout */}
      <section className="bg-white">
        <div className="max-w-7xl mx-auto px-8 py-12">
          <div className="border-b-2 border-black mb-8 pb-2">
            <h3 className="editorial-display text-3xl">More Markets</h3>
          </div>

          <div className="grid grid-cols-3 gap-8">
            {markets.slice(1).map((market, idx) => (
              <motion.article
                key={market.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.15, duration: 0.6 }}
                className="group cursor-pointer border-b border-gray-300 pb-6"
              >
                {/* Category Tag */}
                <div className="editorial-body text-xs uppercase tracking-widest mb-3">
                  <span className="border-b-2 border-black pb-1">{market.category}</span>
                </div>

                {/* Headline */}
                <h4 className="editorial-display text-2xl leading-tight mb-4 group-hover:underline">
                  {market.statement}
                </h4>

                {/* Excerpt */}
                <p className="editorial-body text-sm text-gray-700 leading-relaxed mb-4">
                  {market.excerpt}
                </p>

                {/* Probability Badge */}
                <div className="flex items-center justify-between">
                  <div className="editorial-body text-xs text-gray-500">
                    Vol: ${(market.volume / 1000).toFixed(0)}K
                  </div>
                  <div className="bg-black text-white px-4 py-2">
                    <span className="editorial-display text-2xl">{market.prob}</span>
                    <span className="editorial-body text-xs ml-1">%</span>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* Footer - Credits */}
      <footer className="bg-white border-t-4 border-black">
        <div className="max-w-7xl mx-auto px-8 py-8">
          <div className="grid grid-cols-4 gap-8 editorial-body text-xs">
            <div>
              <div className="font-bold mb-2 uppercase">About</div>
              <div className="text-gray-600">
                Decentralized prediction markets powered by collective intelligence.
              </div>
            </div>
            <div>
              <div className="font-bold mb-2 uppercase">Technology</div>
              <div className="text-gray-600">Built on Sui blockchain</div>
            </div>
            <div>
              <div className="font-bold mb-2 uppercase">Markets</div>
              <div className="text-gray-600">247 active predictions</div>
            </div>
            <div>
              <div className="font-bold mb-2 uppercase">Contact</div>
              <div className="text-gray-600">community@aletheia.markets</div>
            </div>
          </div>
          <div className="mt-8 pt-4 border-t border-gray-300 text-center text-gray-500 text-xs">
            © 2025 The Aletheia • All probabilities subject to market forces
          </div>
        </div>
      </footer>
    </div>
  );
}
