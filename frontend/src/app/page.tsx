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
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      {/* Navigation - Link back to landing */}
      <nav className="max-w-7xl mx-auto mb-8">
        <Link href="/landing">
          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Landing
          </Button>
        </Link>
      </nav>

      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex justify-between items-center mb-8">
            <div>
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <Logo size="lg" animated={true} showText={true} />
                <p className="text-xl text-muted-foreground mt-2">
                  Prediction Market for Truth
                </p>
              </motion.div>
            </div>
            <WalletButton />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="grid gap-6 md:grid-cols-3 mb-8"
          >
            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Create Markets</CardTitle>
                <CardDescription>
                  Create prediction markets for any claim with verifiable
                  evidence
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>Stake & Trade</CardTitle>
                <CardDescription>
                  Stake SUI on YES/NO positions with dynamic odds
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle>AI Verification</CardTitle>
                <CardDescription>
                  AI oracle verifies claims and resolves markets
                </CardDescription>
              </CardHeader>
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
              {showCreateForm ? "Hide Form" : "Create New Market"}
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
