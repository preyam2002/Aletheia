"use client";

import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Target } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MultiOutcomeMarketForm } from "@/components/MultiOutcomeMarketForm";

export default function CreateMarketPage() {
  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Target className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Create New Market
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Create prediction markets with 2-10 possible outcomes
          </p>
        </motion.div>

        {/* Info Alert */}
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Multi-Outcome Markets:</strong> Create prediction markets with 2-10 possible outcomes.
            Ideal for questions like "Which team will win the championship?" or "Who will be the next president?"
            All markets use LMSR (Logarithmic Market Scoring Rule) for automated market making.
          </AlertDescription>
        </Alert>

        {/* Market Form */}
        <Card className="glassmorphic">
          <CardContent className="p-6">
            <MultiOutcomeMarketForm />
          </CardContent>
        </Card>

        {/* Additional Info */}
        <div className="mt-6 grid md:grid-cols-3 gap-4">
          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                LMSR Pricing
              </h4>
              <p className="text-xs text-muted-foreground">
                All markets use Logarithmic Market Scoring Rule (LMSR) for automated
                market making with bounded loss and dynamic pricing.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Target className="h-4 w-4 text-accent" />
                AI Oracle Resolution
              </h4>
              <p className="text-xs text-muted-foreground">
                Markets are resolved automatically by AI oracles analyzing
                evidence and cryptographic proofs stored on Walrus.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Target className="h-4 w-4 text-green-500" />
                Fair & Transparent
              </h4>
              <p className="text-xs text-muted-foreground">
                All market data, evidence, and oracle resolutions are stored on-chain
                for full transparency and verifiability.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
