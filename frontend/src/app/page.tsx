"use client";

import { motion } from "framer-motion";
import { WalletButton } from "@/components/WalletButton";
import { Logo } from "@/components/Logo";
import { CreateMarketForm } from "@/components/CreateMarketForm";
import { LMSRMarketList } from "@/components/LMSRMarketList";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";

export default function Home() {
  const [showCreateForm, setShowCreateForm] = useState(false);

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8 bg-background">
      {/* Navigation - Link back to landing */}
      <nav className="max-w-7xl mx-auto mb-8 border-b-8 border-foreground pb-4">
        <Link href="/landing">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            BACK TO LANDING
          </Button>
        </Link>
      </nav>

      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-12 gap-6">
            <div>
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
              >
                <Logo size="lg" animated={false} showText={true} />
                <p className="brutalist-mono text-sm uppercase mt-2 opacity-60">
                  PREDICTION MARKET FOR TRUTH
                </p>
              </motion.div>
            </div>
            <WalletButton />
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="grid gap-0 md:grid-cols-3 mb-12 border-4 border-foreground"
          >
            <Card className="border-0 border-r-4 border-b-4 md:border-b-0 border-foreground hover:bg-foreground hover:text-background transition-all">
              <CardHeader>
                <CardTitle>CREATE MARKETS</CardTitle>
                <CardDescription>
                  CREATE PREDICTION MARKETS FOR ANY CLAIM WITH VERIFIABLE EVIDENCE
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-0 border-r-0 md:border-r-4 border-b-4 md:border-b-0 border-foreground hover:bg-foreground hover:text-background transition-all">
              <CardHeader>
                <CardTitle>STAKE & TRADE</CardTitle>
                <CardDescription>
                  STAKE SUI ON YES/NO POSITIONS WITH DYNAMIC ODDS
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-0 hover:bg-foreground hover:text-background transition-all">
              <CardHeader>
                <CardTitle>AI VERIFICATION</CardTitle>
                <CardDescription>
                  AI ORACLE VERIFIES CLAIMS AND RESOLVES MARKETS
                </CardDescription>
              </CardHeader>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.2 }}
            className="text-center"
          >
            <Button
              onClick={() => setShowCreateForm(!showCreateForm)}
              size="lg"
            >
              {showCreateForm ? "HIDE FORM" : "CREATE NEW MARKET"}
            </Button>
          </motion.div>
        </header>

        {showCreateForm && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mb-12"
          >
            <CreateMarketForm />
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.3 }}
        >
          <LMSRMarketList />
        </motion.div>
      </div>
    </main>
  );
}
