"use client";

import Link from "next/link";

export default function DesignVariationsIndex() {
  const variations = [
    {
      number: 1,
      name: "Brutalist",
      path: "/design-variations/variation-1-brutalist",
      description: "Heavy typography, stark black/white, geometric blocks, no curves",
    },
    {
      number: 2,
      name: "Art Deco",
      path: "/design-variations/variation-2-artdeco",
      description: "Gold accents, geometric patterns, elegant, luxurious",
    },
    {
      number: 3,
      name: "Organic",
      path: "/design-variations/variation-3-organic",
      description: "Earth tones, rounded shapes, soft shadows, nature-inspired",
    },
    {
      number: 4,
      name: "Maximalist",
      path: "/design-variations/variation-4-maximalist",
      description: "Bold colors, dense layouts, rich textures, vibrant",
    },
    {
      number: 5,
      name: "Cyberpunk",
      path: "/design-variations/variation-5-cyberpunk",
      description: "Neon colors, futuristic, tech aesthetic, dark themes",
    },
    {
      number: 6,
      name: "Minimalist",
      path: "/design-variations/variation-6-minimalist",
      description: "Clean lines, ample whitespace, simple, focused",
    },
    {
      number: 7,
      name: "Editorial",
      path: "/design-variations/variation-7-editorial",
      description: "Magazine-style, typography-focused, sophisticated layouts",
    },
    {
      number: 8,
      name: "Industrial",
      path: "/design-variations/variation-8-industrial",
      description: "Raw materials, utilitarian, mechanical, rugged",
    },
    {
      number: 9,
      name: "Pastel",
      path: "/design-variations/variation-9-pastel",
      description: "Soft colors, gentle gradients, light, airy",
    },
    {
      number: 10,
      name: "Neobrutalism",
      path: "/design-variations/variation-10-neobrutalism",
      description: "Modern brutalist, bright colors, bold shadows, playful",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl font-bold mb-2">Design Variations</h1>
        <p className="text-gray-600 mb-8">
          Explore all design variations for the prediction markets interface
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {variations.map((variation) => (
            <Link
              key={variation.number}
              href={variation.path}
              className="block p-6 bg-white rounded-lg border border-gray-200 hover:border-blue-500 hover:shadow-lg transition-all group"
            >
              <div className="flex items-start justify-between mb-3">
                <span className="text-sm font-semibold text-gray-500">
                  Variation {variation.number}
                </span>
                <span className="text-xs text-gray-400 group-hover:text-blue-500 transition-colors">
                  →
                </span>
              </div>
              <h2 className="text-xl font-bold mb-2 group-hover:text-blue-600 transition-colors">
                {variation.name}
              </h2>
              <p className="text-sm text-gray-600 leading-relaxed">
                {variation.description}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

