"use client";

import { motion } from "framer-motion";
import { WalletButton } from "@/components/WalletButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import {
  Eye,
  Shield,
  Zap,
  Lock,
  TrendingUp,
  Users,
  Brain,
  FileCheck,
  ArrowRight,
  Sparkles,
} from "lucide-react";

export default function LandingPage() {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15,
        delayChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.6,
        ease: [0.25, 0.1, 0.25, 1],
      },
    },
  };

  const logoVariants = {
    hidden: { opacity: 0, scale: 0.8, rotate: -10 },
    visible: {
      opacity: 1,
      scale: 1,
      rotate: 0,
      transition: {
        duration: 0.8,
        ease: "easeOut",
      },
    },
  };

  const floatAnimation = {
    y: [0, -15, 0],
    transition: {
      duration: 3,
      repeat: Infinity,
      ease: "easeInOut",
    },
  };

  return (
    <main className="min-h-screen bg-black overflow-x-hidden">
      {/* Navigation */}
      <nav className="fixed top-0 w-full z-50 backdrop-blur-md bg-black/80 border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-8 py-4 flex justify-between items-center">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="flex items-center gap-3"
          >
            <div className="relative">
              <div className="absolute inset-0 bg-gray-600/20 blur-xl rounded-full"></div>
              <Eye className="h-8 w-8 text-gray-400 relative" />
            </div>
            <span className="text-2xl font-bold text-gray-200">
              Aletheia
            </span>
          </motion.div>
          <div className="flex items-center gap-6">
            <Link href="/">
              <Button variant="ghost" className="text-gray-400 hover:text-gray-200">
                Markets
              </Button>
            </Link>
            <WalletButton />
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-8">
        {/* Animated Background Elements */}
        <div className="absolute inset-0 overflow-hidden">
          <motion.div
            className="absolute top-20 left-10 w-72 h-72 bg-gray-800/20 rounded-full blur-3xl"
            animate={{
              scale: [1, 1.2, 1],
              opacity: [0.1, 0.2, 0.1],
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
          <motion.div
            className="absolute bottom-20 right-10 w-96 h-96 bg-gray-700/20 rounded-full blur-3xl"
            animate={{
              scale: [1.2, 1, 1.2],
              opacity: [0.1, 0.2, 0.1],
            }}
            transition={{
              duration: 10,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        </div>

        <motion.div
          className="max-w-6xl mx-auto text-center relative z-10"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Logo */}
          <motion.div variants={logoVariants} className="mb-8 flex justify-center">
            <div className="relative">
              <motion.div
                className="absolute inset-0 bg-gray-700/20 blur-2xl rounded-full"
                animate={{
                  scale: [1, 1.3, 1],
                  rotate: [0, 180, 360],
                }}
                transition={{
                  duration: 20,
                  repeat: Infinity,
                  ease: "linear",
                }}
              />
              <div className="relative bg-gray-900/50 backdrop-blur-sm p-8 rounded-3xl border border-gray-700/50">
                <Eye className="h-24 w-24 text-gray-400" strokeWidth={1.5} />
              </div>
            </div>
          </motion.div>

          <motion.div variants={itemVariants} className="mb-6">
            <h1 className="text-7xl md:text-8xl font-black mb-4 text-gray-200">
              Aletheia
            </h1>
            <p className="text-2xl text-gray-400 font-light tracking-wide">
              ἀλήθεια • Truth Unconceal</p>
          </motion.div>

          <motion.p
            variants={itemVariants}
            className="text-xl md:text-2xl text-gray-300 mb-4 max-w-3xl mx-auto leading-relaxed"
          >
            From Ancient Greek <span className="italic text-gray-400">ἀλήθεια</span> (alḗtheia):
            <br />
            <span className="text-gray-200 font-semibold">"un-concealment"</span> • <span className="text-gray-200 font-semibold">"un-hiddenness"</span> • <span className="text-gray-200 font-semibold">"truth revealed"</span>
          </motion.p>

          <motion.p
            variants={itemVariants}
            className="text-lg md:text-xl text-gray-400 mb-12 max-w-4xl mx-auto"
          >
            A decentralized prediction market where truth emerges through collective wisdom,
            <br />
            secured by AI verification and encrypted evidence.
          </motion.p>

          <motion.div variants={itemVariants} className="flex gap-4 justify-center flex-wrap">
            <Link href="/">
              <Button
                size="lg"
                className="bg-gray-700 hover:bg-gray-600 text-white px-8 py-6 text-lg font-semibold rounded-xl transition-all hover:scale-105"
              >
                Explore Markets
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <a href="#architecture">
              <Button
                size="lg"
                variant="outline"
                className="border-2 border-gray-600 text-gray-300 hover:bg-gray-800 px-8 py-6 text-lg font-semibold rounded-xl transition-all hover:scale-105"
              >
                Learn How It Works
              </Button>
            </a>
          </motion.div>

          {/* Stats */}
          <motion.div
            variants={itemVariants}
            className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto"
          >
            {[
              { label: "On-Chain Verification", value: "100%", icon: Shield },
              { label: "SEAL Encrypted", value: "E2E", icon: Lock },
              { label: "AI Confidence", value: ">90%", icon: Brain },
            ].map((stat, i) => (
              <motion.div
                key={i}
                className="glassmorphic p-6 rounded-2xl border border-gray-700/50"
                whileHover={{ scale: 1.05, borderColor: "rgba(156, 163, 175, 0.5)" }}
                transition={{ duration: 0.2 }}
              >
                <stat.icon className="h-8 w-8 text-gray-400 mx-auto mb-3" />
                <div className="text-3xl font-bold text-gray-200">{stat.value}</div>
                <div className="text-sm text-gray-400">{stat.label}</div>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* Philosophy Section */}
      <section className="py-20 px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-16">
              <motion.div
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ type: "spring", stiffness: 200, damping: 15 }}
                className="inline-block"
              >
                <Sparkles className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              </motion.div>
              <h2 className="text-5xl font-bold mb-6 text-gray-200">
                The Philosophy of Truth
              </h2>
              <p className="text-xl text-gray-400 max-w-3xl mx-auto">
                Unlike the Roman <span className="italic">veritas</span> (static, fixed truth),
                Aletheia represents truth as an <span className="text-gray-200 font-semibold">ongoing process of unveiling</span>
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <motion.div
                className="glassmorphic p-8 rounded-2xl border border-gray-700/50"
                initial={{ opacity: 0, x: -50 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                whileHover={{ scale: 1.02 }}
              >
                <h3 className="text-2xl font-bold text-gray-300 mb-4">
                  Traditional Truth (Veritas)
                </h3>
                <ul className="space-y-3 text-gray-400">
                  <li className="flex items-start gap-3">
                    <span className="text-gray-500 mt-1">✕</span>
                    <span>Fixed, objective, eternal</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-gray-500 mt-1">✕</span>
                    <span>Declared by authority</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-gray-500 mt-1">✕</span>
                    <span>Hidden from scrutiny</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-gray-500 mt-1">✕</span>
                    <span>Centralized verification</span>
                  </li>
                </ul>
              </motion.div>

              <motion.div
                className="glassmorphic p-8 rounded-2xl border border-gray-700/50 bg-gray-900/30"
                initial={{ opacity: 0, x: 50 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                whileHover={{ scale: 1.02 }}
              >
                <h3 className="text-2xl font-bold text-gray-300 mb-4">
                  Aletheia (Un-concealment)
                </h3>
                <ul className="space-y-3 text-gray-300">
                  <li className="flex items-start gap-3">
                    <span className="text-gray-400 mt-1">✓</span>
                    <span>Dynamic, evolving process</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-gray-400 mt-1">✓</span>
                    <span>Emerges through collective wisdom</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-gray-400 mt-1">✓</span>
                    <span>Transparent verification</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-gray-400 mt-1">✓</span>
                    <span>Decentralized, on-chain proof</span>
                  </li>
                </ul>
              </motion.div>
            </div>

            <motion.div
              className="mt-12 text-center p-8 glassmorphic rounded-2xl border border-gray-700/50"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.3 }}
            >
              <blockquote className="text-xl italic text-gray-300">
                "Aletheia is the state of not being hidden; the state of being evident.
                <br />
                Truth is not found—it is <span className="text-gray-200 font-semibold not-italic">revealed</span>."
              </blockquote>
              <p className="text-gray-500 mt-4">— Heidegger's interpretation of Greek philosophy</p>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Architecture Section */}
      <section id="architecture" className="py-20 px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-16">
              <h2 className="text-5xl font-bold mb-6 text-gray-200">
                Technical Architecture
              </h2>
              <p className="text-xl text-gray-400 max-w-3xl mx-auto">
                A decentralized prediction market powered by LMSR, SEAL encryption, and AI oracles
              </p>
            </div>

            {/* Architecture Flow */}
            <div className="grid gap-6 mb-12">
              {[
                {
                  icon: Users,
                  title: "1. Market Creation",
                  description:
                    "Anyone can create a prediction market with a claim statement and evidence stored on Walrus",
                  tech: "Sui Move • LMSR Algorithm • Walrus Storage",
                  color: "blue",
                },
                {
                  icon: TrendingUp,
                  title: "2. Dynamic Trading",
                  description:
                    "Buy YES/NO shares with LMSR price discovery. Prices adjust based on market confidence.",
                  tech: "Logarithmic Market Scoring Rule • Real-time Probabilities",
                  color: "purple",
                },
                {
                  icon: Lock,
                  title: "3. SEAL Encryption",
                  description:
                    "Submit early resolution evidence encrypted with SEAL. Only the oracle can decrypt.",
                  tech: "Identity-Based Encryption • Sui Key Servers • E2E Privacy",
                  color: "pink",
                },
                {
                  icon: Brain,
                  title: "4. AI Oracle Verification",
                  description:
                    "Oracle decrypts evidence, uses AI to analyze, and resolves markets when confidence ≥90%.",
                  tech: "OpenAI GPT-4 • Automated Resolution • On-chain Verification",
                  color: "cyan",
                },
                {
                  icon: FileCheck,
                  title: "5. Redemption",
                  description:
                    "Winners redeem shares 1:1 for SUI. Losers receive nothing. All on-chain and transparent.",
                  tech: "Smart Contract Payouts • Instant Settlement",
                  color: "green",
                },
              ].map((step, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                >
                  <Card
                    className="glassmorphic border-gray-700/50 hover:border-gray-600/60 transition-all"
                  >
                    <CardHeader>
                      <div className="flex items-start gap-4">
                        <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                          <step.icon className="h-8 w-8 text-gray-400" />
                        </div>
                        <div className="flex-1">
                          <CardTitle className="text-2xl mb-2 text-gray-200">{step.title}</CardTitle>
                          <p className="text-gray-400">{step.description}</p>
                          <div className="mt-3 inline-block px-3 py-1 rounded-full bg-gray-800/60 border border-gray-700">
                            <code className="text-xs text-gray-400">{step.tech}</code>
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                  </Card>
                </motion.div>
              ))}
            </div>

            {/* Tech Stack */}
            <motion.div
              className="glassmorphic p-8 rounded-2xl border border-blue-400/30"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h3 className="text-2xl font-bold text-center mb-8 text-gray-300">
                Powered By Modern Web3 Stack
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {[
                  { name: "Sui Blockchain", desc: "Layer-1 chain" },
                  { name: "Walrus", desc: "Decentralized storage" },
                  { name: "SEAL", desc: "Encryption layer" },
                  { name: "OpenAI", desc: "AI verification" },
                  { name: "MongoDB", desc: "Event indexing" },
                  { name: "Next.js", desc: "React framework" },
                  { name: "TypeScript", desc: "Type safety" },
                  { name: "Move", desc: "Smart contracts" },
                ].map((tech, i) => (
                  <motion.div
                    key={i}
                    className="text-center p-4 rounded-xl bg-gray-800/40 border border-gray-700/50 hover:border-gray-600/50 transition-all"
                    whileHover={{ scale: 1.05, y: -5 }}
                    initial={{ opacity: 0, scale: 0.9 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.3, delay: i * 0.05 }}
                  >
                    <Zap className="h-6 w-6 text-gray-400 mx-auto mb-2" />
                    <div className="font-semibold text-gray-200">{tech.name}</div>
                    <div className="text-xs text-gray-500">{tech.desc}</div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-16">
              <h2 className="text-5xl font-bold mb-6 text-gray-200">
                Why Aletheia?
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  icon: Shield,
                  title: "Trustless Verification",
                  description:
                    "All markets resolved on-chain by AI oracle. No human bias, no manipulation.",
                },
                {
                  icon: Lock,
                  title: "Privacy-First",
                  description:
                    "SEAL encryption ensures only authorized parties can access sensitive evidence.",
                },
                {
                  icon: TrendingUp,
                  title: "Fair Price Discovery",
                  description:
                    "LMSR algorithm ensures accurate probability-based pricing for all participants.",
                },
              ].map((feature, i) => (
                <motion.div
                  key={i}
                  className="glassmorphic p-8 rounded-2xl border border-gray-700/50"
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  whileHover={{ scale: 1.05, borderColor: "rgba(156, 163, 175, 0.5)" }}
                >
                  <motion.div animate={floatAnimation}>
                    <feature.icon className="h-12 w-12 text-gray-400 mb-4" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-gray-200 mb-3">{feature.title}</h3>
                  <p className="text-gray-400">{feature.description}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-8 relative">
        <motion.div
          className="max-w-4xl mx-auto text-center glassmorphic p-12 rounded-3xl border border-gray-700/50 relative overflow-hidden"
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <div className="relative z-10">
            <motion.div
              animate={{
                rotate: [0, 5, -5, 0],
              }}
              transition={{
                duration: 5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <Eye className="h-16 w-16 text-gray-400 mx-auto mb-6" />
            </motion.div>
            <h2 className="text-4xl font-bold mb-4 text-gray-200">
              Ready to Reveal the Truth?
            </h2>
            <p className="text-xl text-gray-400 mb-8 max-w-2xl mx-auto">
              Join the decentralized prediction market where truth emerges through wisdom,
              not authority.
            </p>
            <div className="flex gap-4 justify-center flex-wrap">
              <Link href="/">
                <Button
                  size="lg"
                  className="bg-gray-700 hover:bg-gray-600 text-white px-10 py-6 text-lg font-semibold rounded-xl"
                >
                  Launch App
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-800 py-12 px-8 mt-20">
        <div className="max-w-6xl mx-auto text-center text-gray-500">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Eye className="h-6 w-6 text-gray-400" />
            <span className="text-xl font-bold text-gray-300">Aletheia</span>
          </div>
          <p className="mb-2">
            ἀλήθεια • Truth through collective wisdom
          </p>
          <p className="text-sm text-gray-600">
            Built with Sui, Walrus, SEAL, and OpenAI
          </p>
        </div>
      </footer>
    </main>
  );
}
