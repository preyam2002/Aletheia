"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

// Mock market data
const mockMarkets = [
  {
    id: "1",
    statement: "Will Bitcoin reach $100,000 by end of 2024?",
    probabilityYes: 6500, // 65%
    closeTime: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
    isResolved: false,
    category: "crypto",
  },
  {
    id: "2",
    statement: "Will AI achieve AGI before 2030?",
    probabilityYes: 4200, // 42%
    closeTime: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
    isResolved: false,
    category: "technology",
  },
  {
    id: "3",
    statement: "Will the US have a recession in 2024?",
    probabilityYes: 3500, // 35%
    closeTime: Date.now() + 14 * 24 * 60 * 60 * 1000, // 14 days
    isResolved: false,
    category: "economics",
  },
];

interface MarketCardVariantProps {
  market: typeof mockMarkets[0];
  level: number;
}

function MarketCardVariant({ market, level }: MarketCardVariantProps) {
  const probabilityYes = market.probabilityYes / 100;
  const probabilityNo = 100 - probabilityYes;
  const isClosed = Date.now() > market.closeTime;

  // Style configurations for each level
  const getStyles = (level: number) => {
    switch (level) {
      case 1: // Maximum Aggression
        return {
          cardBorder: "border-8 border-foreground",
          cardPadding: "p-4",
          titleClass: "brutalist-title text-2xl uppercase font-black text-foreground",
          textClass: "brutalist-mono text-xs uppercase font-bold text-foreground",
          badgeClass: "brutalist-mono text-[10px] uppercase font-bold border-4 border-foreground",
          buttonClass: "brutalist-mono text-xs uppercase font-bold border-4 border-foreground",
          progressBorder: "border-4 border-foreground",
          spacing: "gap-2",
          rounded: "rounded-none",
          contrast: "text-foreground border-foreground",
          progressBg: "bg-foreground",
        };
      case 2: // High Aggression
        return {
          cardBorder: "border-[6px] border-foreground",
          cardPadding: "p-5",
          titleClass: "text-xl uppercase font-black text-foreground",
          textClass: "text-xs uppercase font-bold text-foreground",
          badgeClass: "text-[10px] uppercase font-bold border-[3px] border-foreground",
          buttonClass: "text-xs uppercase font-bold border-[3px] border-foreground",
          progressBorder: "border-[3px] border-foreground",
          spacing: "gap-3",
          rounded: "rounded-none",
          contrast: "text-foreground border-foreground",
          progressBg: "bg-foreground",
        };
      case 3: // Medium-High Aggression
        return {
          cardBorder: "border-4 border-foreground",
          cardPadding: "p-5",
          titleClass: "text-lg font-bold capitalize text-foreground",
          textClass: "text-xs font-bold normal-case text-foreground",
          badgeClass: "text-[10px] font-bold border-2 border-foreground capitalize",
          buttonClass: "text-xs font-bold border-2 border-foreground capitalize",
          progressBorder: "border-2 border-foreground",
          spacing: "gap-3",
          rounded: "rounded-none",
          contrast: "text-foreground border-foreground",
          progressBg: "bg-foreground",
        };
      case 4: // Medium Aggression
        return {
          cardBorder: "border-[3px] border-foreground/90",
          cardPadding: "p-6",
          titleClass: "text-lg font-bold normal-case text-foreground/90",
          textClass: "text-sm font-semibold normal-case text-foreground/90",
          badgeClass: "text-xs font-bold border-2 border-foreground/90 normal-case",
          buttonClass: "text-sm font-bold border-2 border-foreground/90 normal-case",
          progressBorder: "border-2 border-foreground/90",
          spacing: "gap-4",
          rounded: "rounded-sm",
          contrast: "text-foreground/90 border-foreground/90",
          progressBg: "bg-foreground/90",
        };
      case 5: // Medium-Low Aggression
        return {
          cardBorder: "border-2 border-foreground/80",
          cardPadding: "p-6",
          titleClass: "text-lg font-semibold normal-case text-foreground/80",
          textClass: "text-sm font-medium normal-case text-foreground/80",
          badgeClass: "text-xs font-semibold border border-foreground/80 normal-case",
          buttonClass: "text-sm font-semibold border border-foreground/80 normal-case",
          progressBorder: "border border-foreground/80",
          spacing: "gap-4",
          rounded: "rounded-sm",
          contrast: "text-foreground/80 border-foreground/80",
          progressBg: "bg-foreground/80",
        };
      case 6: // Low Aggression
        return {
          cardBorder: "border border-foreground/60",
          cardPadding: "p-6",
          titleClass: "text-lg font-medium normal-case text-foreground/60",
          textClass: "text-sm font-normal normal-case text-foreground/60",
          badgeClass: "text-xs font-medium border border-foreground/60 normal-case",
          buttonClass: "text-sm font-medium border border-foreground/60 normal-case",
          progressBorder: "border border-foreground/60",
          spacing: "gap-5",
          rounded: "rounded-md",
          contrast: "text-foreground/60 border-foreground/60",
          progressBg: "bg-foreground/60",
        };
      case 7: // Minimal Aggression
        return {
          cardBorder: "border border-foreground/40",
          cardPadding: "p-7",
          titleClass: "text-lg font-light normal-case text-foreground/40",
          textClass: "text-sm font-light normal-case text-foreground/40",
          badgeClass: "text-xs font-normal border border-foreground/40 normal-case",
          buttonClass: "text-sm font-normal border border-foreground/40 normal-case",
          progressBorder: "border border-foreground/40",
          spacing: "gap-5",
          rounded: "rounded-md",
          contrast: "text-foreground/40 border-foreground/40",
          progressBg: "bg-foreground/40",
        };
      case 8: // Very Minimal
        return {
          cardBorder: "border-0 shadow-sm",
          cardPadding: "p-8",
          titleClass: "text-lg font-normal normal-case text-muted-foreground",
          textClass: "text-sm font-normal normal-case text-muted-foreground",
          badgeClass: "text-xs font-normal border-0 shadow-sm normal-case bg-secondary",
          buttonClass: "text-sm font-normal border-0 shadow-sm normal-case",
          progressBorder: "border-0",
          spacing: "gap-6",
          rounded: "rounded-lg",
          contrast: "text-muted-foreground",
          progressBg: "bg-muted-foreground/40",
        };
      case 9: // Soft Modern
        return {
          cardBorder: "border-0 shadow-md",
          cardPadding: "p-8",
          titleClass: "text-lg font-normal normal-case text-muted-foreground",
          textClass: "text-sm font-normal normal-case text-muted-foreground",
          badgeClass: "text-xs font-normal border-0 shadow-sm normal-case bg-secondary",
          buttonClass: "text-sm font-normal border-0 shadow-md normal-case",
          progressBorder: "border-0",
          spacing: "gap-6",
          rounded: "rounded-lg",
          contrast: "text-muted-foreground",
          progressBg: "bg-muted-foreground/30",
        };
      case 10: // Ultra Soft
        return {
          cardBorder: "border-0 shadow-sm",
          cardPadding: "p-10",
          titleClass: "text-lg font-light normal-case text-muted-foreground/60",
          textClass: "text-sm font-light normal-case text-muted-foreground/60",
          badgeClass: "text-xs font-light border-0 shadow-sm normal-case bg-secondary/50",
          buttonClass: "text-sm font-light border-0 shadow-sm normal-case",
          progressBorder: "border-0",
          spacing: "gap-8",
          rounded: "rounded-xl",
          contrast: "text-muted-foreground/60",
          progressBg: "bg-muted-foreground/20",
        };
      default:
        return getStyles(1);
    }
  };

  const styles = getStyles(level);

  return (
    <Card
      className={`${styles.cardBorder} ${styles.rounded} ${styles.cardPadding} bg-card text-card-foreground transition-all`}
    >
      <CardHeader className={`${styles.spacing} border-b-0 pb-0`}>
        <div className="flex items-start justify-between flex-wrap gap-2">
          <Badge
            className={`${styles.badgeClass} ${styles.rounded} bg-background`}
            variant="secondary"
          >
            Active Market
          </Badge>
          <Badge
            variant="outline"
            className={`${styles.badgeClass} ${styles.rounded}`}
          >
            {market.category}
          </Badge>
        </div>
        <CardTitle className={styles.titleClass}>{market.statement}</CardTitle>
      </CardHeader>
      <CardContent className={`${styles.spacing} pt-4`}>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className={styles.textClass}>YES</span>
              <span className={styles.textClass}>{probabilityYes.toFixed(1)}%</span>
            </div>
            <div
              className={`relative h-2 w-full ${styles.progressBorder} bg-background ${styles.rounded}`}
            >
              <div
                className={`h-full transition-all ${styles.progressBg}`}
                style={{ width: `${probabilityYes}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className={styles.textClass}>NO</span>
              <span className={styles.textClass}>{probabilityNo.toFixed(1)}%</span>
            </div>
            <div
              className={`relative h-2 w-full ${styles.progressBorder} bg-background ${styles.rounded}`}
            >
              <div
                className={`h-full transition-all ${styles.progressBg}`}
                style={{ width: `${probabilityNo}%` }}
              />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className={styles.textClass}>
            {isClosed ? "Closed" : "Closes in 7 days"}
          </span>
          <Button
            className={`${styles.buttonClass} ${styles.rounded}`}
            variant="outline"
          >
            View Details
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

const levelDescriptions = [
  {
    level: 1,
    name: "Maximum Aggression",
    description: "8px borders, uppercase bold text, pure black/white contrast, tight spacing",
  },
  {
    level: 2,
    name: "High Aggression",
    description: "6px borders, uppercase semi-bold text, high contrast (90% black), moderate spacing",
  },
  {
    level: 3,
    name: "Medium-High Aggression",
    description: "4px borders, mixed case bold text, medium-high contrast (80% black), comfortable spacing",
  },
  {
    level: 4,
    name: "Medium Aggression",
    description: "3px borders, normal case bold text, medium contrast (70% black), generous spacing",
  },
  {
    level: 5,
    name: "Medium-Low Aggression",
    description: "2px borders, normal case semi-bold text, medium-low contrast (60% black), very generous spacing",
  },
  {
    level: 6,
    name: "Low Aggression",
    description: "1px borders, normal case regular text, low contrast (50% gray), ample spacing",
  },
  {
    level: 7,
    name: "Minimal Aggression",
    description: "1px subtle borders, normal case light text, soft contrast (40% gray), maximum spacing",
  },
  {
    level: 8,
    name: "Very Minimal",
    description: "No borders, subtle shadows, normal case regular text, very soft contrast (30% gray), rounded corners",
  },
  {
    level: 9,
    name: "Soft Modern",
    description: "Subtle shadows only, normal case regular text, soft colors (20% gray), rounded corners",
  },
  {
    level: 10,
    name: "Ultra Soft",
    description: "No borders, soft shadows, normal case light text, very soft colors (10% gray), maximum spacing",
  },
];

export default function UITestPage() {
  return (
    <div className="min-h-screen bg-background p-6 md:p-8 lg:p-12">
      <div className="max-w-7xl mx-auto">
        <div className="mb-12">
          <h1 className="brutalist-title text-4xl md:text-5xl mb-4 pb-4 border-b-8 border-foreground">
            UI Aggression Level Test
          </h1>
          <p className="brutalist-mono text-sm uppercase opacity-60 max-w-3xl">
            Compare 10 different design variations from maximum brutalist aggression to ultra-soft minimalism.
            Each level progressively reduces visual weight, border thickness, typography intensity, and contrast.
          </p>
        </div>

        <div className="space-y-16">
          {levelDescriptions.map((desc) => (
            <div key={desc.level} className="space-y-6">
              <div className="border-b-4 border-foreground pb-4">
                <div className="flex items-baseline gap-4 flex-wrap">
                  <h2 className="brutalist-title text-2xl md:text-3xl">
                    Level {desc.level}: {desc.name}
                  </h2>
                  <Badge variant="outline" className="brutalist-mono text-xs uppercase">
                    Aggression: {desc.level}/10
                  </Badge>
                </div>
                <p className="brutalist-mono text-xs uppercase opacity-60 mt-2">
                  {desc.description}
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {mockMarkets.map((market) => (
                  <MarketCardVariant
                    key={`${desc.level}-${market.id}`}
                    market={market}
                    level={desc.level}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-16 pt-8 border-t-8 border-foreground">
          <Card className="border-4 border-foreground">
            <CardHeader>
              <CardTitle className="brutalist-title text-xl">
                Design Comparison Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 brutalist-mono text-xs uppercase">
              <div>
                <strong>Borders:</strong> 8px → 6px → 4px → 3px → 2px → 1px → subtle → none
              </div>
              <div>
                <strong>Typography:</strong> Uppercase Bold → Mixed Case → Normal Case → Light
              </div>
              <div>
                <strong>Contrast:</strong> Pure Black → 90% → 80% → 70% → 60% → 50% → 40% → 30% → 20% → 10%
              </div>
              <div>
                <strong>Spacing:</strong> Tight → Moderate → Generous → Maximum
              </div>
              <div>
                <strong>Corners:</strong> Sharp → Rounded-sm → Rounded-md → Rounded-lg → Rounded-xl
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

