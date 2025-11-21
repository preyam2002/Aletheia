"use client";

import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Binary, Target } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { UnifiedMarketForm } from "@/components/UnifiedMarketForm";

export default function CreateMarketPage() {
  return (
    <>
        {/* Info Alert */}
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Create Markets:</strong> Start with a binary YES/NO market or add custom outcomes for
            multi-outcome markets (2-10 options). Sealed markets provide privacy for traders.
            Multi-outcome markets may require admin permissions.
          </AlertDescription>
        </Alert>

        {/* Unified Market Form */}
        <UnifiedMarketForm />

        {/* Additional Info */}
        <div className="mt-6 grid md:grid-cols-3 gap-4">
          <Card className="">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Binary className="h-4 w-4 text-primary" />
                LMSR Pricing
              </h4>
              <p className="text-xs text-muted-foreground">
                All markets use Logarithmic Market Scoring Rule (LMSR) for automated
                market making with bounded loss and dynamic pricing.
              </p>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Target className="h-4 w-4 text-accent" />
                AI Oracle Resolution
              </h4>
              <p className="text-xs text-muted-foreground">
                Markets are resolved automatically by AI oracles (GPT-4) analyzing
                evidence and cryptographic proofs stored on Walrus.
              </p>
            </CardContent>
          </Card>

          <Card className="">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-500" />
                Fair & Transparent
              </h4>
              <p className="text-xs text-muted-foreground">
                All market data, evidence, and oracle resolutions are stored on-chain
                for full transparency and verifiability.
              </p>
            </CardContent>
          </Card>

          {/* Yielding Markets - Coming Soon */}
          {/* <Card className="bg-gradient-to-br from-yellow-500/5 to-orange-500/5 border-yellow-500/20">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-yellow-500" />
                Yield Earning
              </h4>
              <p className="text-xs text-muted-foreground">
                Yielding markets automatically deposit all bets into a yield vault,
                earning 5% APR. Even losers get consolation yield!
              </p>
            </CardContent>
          </Card> */}
        </div>
    </>
  );
}
