"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

// Map of slugs to component imports
const variationComponents: Record<string, () => Promise<{ default: React.ComponentType<any> }>> = {
  "variation-1-brutalist": () => import("../variation-1-brutalist"),
  "variation-2-artdeco": () => import("../variation-2-artdeco"),
  "variation-3-organic": () => import("../variation-3-organic"),
  "variation-4-maximalist": () => import("../variation-4-maximalist"),
  "variation-5-cyberpunk": () => import("../variation-5-cyberpunk"),
  "variation-6-minimalist": () => import("../variation-6-minimalist"),
  "variation-7-editorial": () => import("../variation-7-editorial"),
  "variation-8-industrial": () => import("../variation-8-industrial"),
  "variation-9-pastel": () => import("../variation-9-pastel"),
  "variation-10-neobrutalism": () => import("../variation-10-neobrutalism"),
};

export default function VariationPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [VariationComponent, setVariationComponent] = useState<React.ComponentType<any> | null>(null);

  useEffect(() => {
    if (slug && variationComponents[slug]) {
      variationComponents[slug]().then((module) => {
        setVariationComponent(() => module.default);
      });
    }
  }, [slug]);

  if (!slug || !variationComponents[slug]) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Variation Not Found</h1>
          <p className="text-gray-600">The requested design variation does not exist.</p>
        </div>
      </div>
    );
  }

  if (!VariationComponent) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  return <VariationComponent />;
}

