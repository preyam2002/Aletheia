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
    <main className="relative min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      {/* Terminal Header Bar */}
      <div className="max-w-7xl mx-auto mb-6 border-b-2 border-cyan-400 pb-4">
        <div className="cyber-mono text-sm text-cyan-400/60 mb-2">
          $ cd /markets/active
        </div>
        <div className="flex items-center justify-between">
          <div className="cyber-mono text-xs flex gap-6 text-cyan-400/60">
            <span>&gt; STATUS: <span className="text-green-400 terminal-cursor">ONLINE_</span></span>
            <span>&gt; NETWORK: <span className="text-cyan-400">MAINNET</span></span>
          </div>
          <WalletButton />
        </div>
      </div>

      {/* Navigation - Link back to landing */}
      <nav className="max-w-7xl mx-auto mb-8">
        <Link href="/landing">
          <Button variant="ghost" size="sm">
            &lt; BACK_TO_LANDING
          </Button>
        </Link>
      </nav>

      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="mb-8">
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <h1 className="cyber-title text-6xl neon-text mb-2">
                PREDICTION_
              </h1>
              <h2 className="cyber-audio text-4xl neon-pink glitch-text mb-4">
                MARKETS.EXE
              </h2>
              <p className="cyber-mono text-lg text-cyan-400/60">
                &gt; TRUTH_VERIFICATION_PROTOCOL
              </p>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="grid gap-6 md:grid-cols-3 mb-8"
          >
            <Card className="p-6">
              <div className="cyber-mono text-xs text-cyan-400/60 mb-2">[MODULE_01]</div>
              <CardTitle className="mb-3">CREATE_MARKETS</CardTitle>
              <p className="cyber-mono text-xs text-cyan-400/80">
                &gt; Create prediction markets for any claim with verifiable evidence
              </p>
            </Card>

            <Card className="p-6">
              <div className="cyber-mono text-xs text-pink-400/60 mb-2">[MODULE_02]</div>
              <CardTitle className="mb-3">STAKE_&_TRADE</CardTitle>
              <p className="cyber-mono text-xs text-cyan-400/80">
                &gt; Stake SUI on YES/NO positions with dynamic odds
              </p>
            </Card>

            <Card className="p-6">
              <div className="cyber-mono text-xs text-green-400/60 mb-2">[MODULE_03]</div>
              <CardTitle className="mb-3">AI_VERIFICATION</CardTitle>
              <p className="cyber-mono text-xs text-cyan-400/80">
                &gt; AI oracle verifies claims and resolves markets
              </p>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="text-center"
          >
            <Button
              onClick={() => setShowCreateForm(!showCreateForm)}
              size="lg"
            >
              {showCreateForm ? "&gt; HIDE_FORM()" : "&gt; CREATE_NEW_MARKET()"}
            </Button>
          </motion.div>
        </header>

        {showCreateForm && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-12"
          >
            <CreateMarketForm />
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.6 }}
        >
          <LMSRMarketList />
        </motion.div>
      </div>
    </main>
  );
}
