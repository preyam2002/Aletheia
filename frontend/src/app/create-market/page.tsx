"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Binary, Target, Shield, TrendingUp } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { UnifiedMarketForm } from "@/components/UnifiedMarketForm";
import { useAdmin } from "@/contexts/AdminContext";
import { Spinner } from "@/components/ui/spinner";

export default function CreateMarketPage() {
  const { isAdmin } = useAdmin();
  const router = useRouter();

  // Redirect non-admins to home page
  useEffect(() => {
    if (isAdmin === false) {
      router.push("/");
    }
  }, [isAdmin, router]);

  // Show loading state while checking admin status
  if (isAdmin === undefined || isAdmin === false) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Access Restricted
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center gap-4">
              <Spinner size="lg" />
              <p className="text-sm text-muted-foreground text-center">
                Checking permissions...
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <>
        {/* Info Alert */}
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Admin Only:</strong> Market creation is restricted to administrators. Start with a binary YES/NO market
            or add custom outcomes for multi-outcome markets (2-10 options). Sealed markets provide privacy for traders.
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
