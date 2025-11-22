"use client";

import { motion, useScroll, useTransform, useSpring } from "framer-motion";
import { WalletButton } from "@/components/WalletButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import {
  Shield,
  Zap,
  Lock,
  TrendingUp,
  Users,
  Brain,
  FileCheck,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  XCircle,
  Wallet,
} from "lucide-react";
import { EyeOfHorusIcon } from "@/components/Logo";
import Image from "next/image";
import { useRef } from "react";

export default function LandingPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const springConfig = { stiffness: 100, damping: 30, restDelta: 0.001 };
  const smoothProgress = useSpring(scrollYProgress, springConfig);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.12,
        delayChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 40 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.8,
        ease: [0.22, 1, 0.36, 1] as any,
      },
    },
  };

  const logoVariants = {
    hidden: { opacity: 0, scale: 0.8, rotateY: -180 },
    visible: {
      opacity: 1,
      scale: 1,
      rotateY: 0,
      transition: {
        duration: 1.2,
        ease: [0.22, 1, 0.36, 1] as any,
      },
    },
  };

  return (
    <main
      ref={containerRef}
      className="min-h-screen bg-background overflow-x-hidden"
    >
      {/* Animated background gradient orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <motion.div
          className="absolute top-0 left-1/4 w-[600px] h-[600px] rounded-full blur-3xl opacity-20"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--primary)) 0%, transparent 70%)",
          }}
          animate={{
            scale: [1, 1.3, 1],
            x: [0, 100, 0],
            y: [0, 50, 0],
          }}
          transition={{
            duration: 20,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
        <motion.div
          className="absolute bottom-0 right-1/4 w-[800px] h-[800px] rounded-full blur-3xl opacity-20"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--accent)) 0%, transparent 70%)",
          }}
          animate={{
            scale: [1.3, 1, 1.3],
            x: [0, -100, 0],
            y: [0, -50, 0],
          }}
          transition={{
            duration: 25,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 w-[500px] h-[500px] rounded-full blur-3xl opacity-10"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--success)) 0%, transparent 70%)",
            x: "-50%",
            y: "-50%",
          }}
          animate={{
            scale: [1, 1.5, 1],
            rotate: [0, 180, 360],
          }}
          transition={{
            duration: 30,
            repeat: Infinity,
            ease: "linear",
          }}
        />
      </div>

      {/* Navigation */}
      <nav className="fixed top-0 w-full z-50 backdrop-blur-xl bg-background/80 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex justify-between items-center">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3"
          >
            <motion.div
              className="relative"
              whileHover={{ scale: 1.1 }}
              transition={{ type: "spring", stiffness: 400, damping: 10 }}
            >
              <motion.div
                className="absolute inset-0 bg-primary/20 blur-xl rounded-full"
                animate={{ scale: [1, 1.05, 1] }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <EyeOfHorusIcon className="h-8 w-8 text-primary relative" />
            </motion.div>
            <span className="text-2xl font-bold gradient-text-animated">
              Aletheia
            </span>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-4 lg:gap-6"
          >
            <Link href="/">
              <Button
                variant="ghost"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Markets
              </Button>
            </Link>
            <WalletButton />
          </motion.div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-24 px-6 lg:px-8">
        <motion.div
          className="max-w-6xl mx-auto text-center relative z-10"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Logo with 3D effect */}
          <motion.div
            variants={logoVariants}
            className="mb-10 flex justify-center perspective-1000"
          >
            <motion.div
              className="relative"
              whileHover={{ scale: 1.05, rotateY: 15 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
            >
              <motion.div
                className="absolute inset-0 bg-primary/30 blur-3xl rounded-full"
                animate={{
                  scale: [1, 1.4, 1],
                  opacity: [0.3, 0.5, 0.3],
                }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <div className="relative-glow p-10 ">
                <EyeOfHorusIcon className="h-28 w-28 text-primary" />
              </div>
            </motion.div>
          </motion.div>

          <motion.div variants={itemVariants} className="mb-8">
            <h1 className="text-7xl md:text-8xl lg:text-9xl brutalist-title mb-6 text-reveal">
              ALETHEIA
            </h1>
            <motion.p
              className="text-2xl md:text-3xl brutalist-mono font-bold uppercase tracking-wider animate-slide-up delay-300"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.8 }}
            >
              <span
                className="border-4 border-foreground bg-foreground text-background px-2 greek-text"
                lang="el"
              >
                ἀλήθεια
              </span>{" "}
              • TRUTH UNVEILED
            </motion.p>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="border-4 border-foreground bg-background p-6 mb-6 max-w-3xl mx-auto animate-slide-in-left delay-400"
          >
            <p className="text-xl md:text-2xl brutalist-mono uppercase leading-relaxed">
              FROM ANCIENT GREEK
              {/* <span
                className="bg-foreground text-background px-1 greek-text"
                lang="el"
              >
                ἀλήθεια
              </span>{" "}
              (ALḖTHEIA):
              <br /> */}
              <br />
              <span className="border-b-4 border-foreground inline-block mt-2">
                &ldquo;UN-CONCEALMENT&rdquo;
              </span>{" "}
              •{" "}
              <span className="border-b-4 border-foreground inline-block">
                &ldquo;UN-HIDDENNESS&rdquo;
              </span>{" "}
              •{" "}
              <span className="border-b-4 border-foreground inline-block">
                &ldquo;TRUTH REVEALED&rdquo;
              </span>
            </p>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="border-8 border-foreground bg-foreground text-background p-6 mb-12 max-w-4xl mx-auto animate-slide-in-right delay-500"
          >
            <p className="text-lg md:text-xl brutalist-mono uppercase font-bold">
              A DECENTRALIZED PREDICTION MARKET WHERE TRUTH EMERGES THROUGH
              COLLECTIVE WISDOM,
              <br />
              SECURED BY AI VERIFICATION AND ENCRYPTED EVIDENCE.
            </p>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="flex gap-4 justify-center flex-wrap"
          >
            <Link href="/">
              <motion.div
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 10 }}
              >
                <Button
                  size="lg"
                  className="bg-primary hover:bg-primary/90 text-primary-foreground px-10 py-7 text-lg font-semibold  shadow-lg shadow-primary/20 transition-all"
                >
                  Explore Markets
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </motion.div>
            </Link>
            <a href="#architecture">
              <motion.div
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 10 }}
              >
                <Button
                  size="lg"
                  variant="outline"
                  className="border-2 border-primary/30 text-foreground hover:bg-primary/10 hover:border-primary/50 px-10 py-7 text-lg font-semibold  transition-all"
                >
                  Learn How It Works
                </Button>
              </motion.div>
            </a>
          </motion.div>

          {/* Stats Cards */}
          <motion.div
            variants={itemVariants}
            className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto"
          >
            {[
              {
                label: "Verified Results",
                value: "100%",
                icon: Shield,
                color: "primary",
              },
              {
                label: "Privacy Protected",
                value: "E2E",
                icon: Lock,
                color: "accent",
              },
              {
                label: "AI Confidence",
                value: ">90%",
                icon: Brain,
                color: "success",
              },
            ].map((stat, i) => (
              <motion.div
                key={i}
                className="p-8  group cursor-pointer"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.6, delay: i * 0.1 }}
                whileHover={{ scale: 1.05, y: -5 }}
              >
                <motion.div
                  animate={{ y: [0, -20, 0] }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: i * 0.2,
                  }}
                >
                  <stat.icon
                    className={`h-10 w-10 text-${stat.color} mx-auto mb-4`}
                  />
                </motion.div>
                <div className="text-4xl font-bold gradient-text mb-2">
                  {stat.value}
                </div>
                <div className="text-sm text-muted-foreground">
                  {stat.label}
                </div>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* Philosophy Section */}
      <section className="py-24 px-6 lg:px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-20">
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                whileInView={{ scale: 1, rotate: 0 }}
                viewport={{ once: true }}
                transition={{
                  type: "spring",
                  stiffness: 200,
                  damping: 15,
                  delay: 0.2,
                }}
                className="inline-block mb-6"
              >
                <motion.div
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <Sparkles className="h-14 w-14 text-warning mx-auto" />
                </motion.div>
              </motion.div>
              <motion.h2
                className="text-5xl md:text-6xl font-bold mb-6 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.3 }}
              >
                The Philosophy of Truth
              </motion.h2>
              <motion.p
                className="text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.4 }}
              >
                Unlike the Roman{" "}
                <span className="italic text-foreground">veritas</span> (static,
                fixed truth), Aletheia represents truth as an{" "}
                <span className="text-primary font-semibold">
                  ongoing process of unveiling
                </span>
              </motion.p>
            </div>

            <div className="grid md:grid-cols-2 gap-8 mb-12">
              <motion.div
                className="p-10 "
                initial={{ opacity: 0, x: -60 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.02, y: -5 }}
              >
                <h3 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-3">
                  <XCircle className="h-6 w-6 text-destructive" />
                  Traditional Truth (Veritas)
                </h3>
                <ul className="space-y-4 text-muted-foreground">
                  {[
                    "Fixed, objective, eternal",
                    "Declared by authority",
                    "Hidden from scrutiny",
                    "Centralized verification",
                  ].map((item, i) => (
                    <motion.li
                      key={i}
                      className="flex items-start gap-3 text-lg"
                      initial={{ opacity: 0, x: -20 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.1 }}
                    >
                      <span className="text-destructive/60 mt-1 text-xl">
                        ✕
                      </span>
                      <span>{item}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>

              <motion.div
                className="p-10  relative overflow-hidden"
                initial={{ opacity: 0, x: 60 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.02, y: -5 }}
              >
                <motion.div
                  className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-accent/10"
                  animate={{
                    opacity: [0.3, 0.6, 0.3],
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                />
                <h3 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-3 relative z-10">
                  <CheckCircle2 className="h-6 w-6 text-success" />
                  Aletheia (Un-concealment)
                </h3>
                <ul className="space-y-4 text-foreground/90 relative z-10">
                  {[
                    "Dynamic, evolving process",
                    "Emerges through collective wisdom",
                    "Transparent verification",
                    "Decentralized, on-chain proof",
                  ].map((item, i) => (
                    <motion.li
                      key={i}
                      className="flex items-start gap-3 text-lg"
                      initial={{ opacity: 0, x: 20 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.1 }}
                    >
                      <span className="text-success mt-1 text-xl">✓</span>
                      <span>{item}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            </div>

            <motion.div
              className="p-10  relative overflow-hidden"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.8, delay: 0.3 }}
              whileHover={{ scale: 1.01 }}
            >
              <blockquote className="text-xl md:text-2xl italic text-foreground/90 text-center">
                &ldquo;Aletheia is the state of not being hidden; the state of
                being evident.
                <br />
                Truth is not found—it is{" "}
                <span className="text-primary font-semibold not-italic">
                  revealed
                </span>
                .&rdquo;
              </blockquote>
              <p className="text-muted-foreground mt-6 text-center">
                — Heidegger&apos;s interpretation of Greek philosophy
              </p>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Architecture Section */}
      <section id="architecture" className="py-24 px-6 lg:px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-20">
              <motion.h2
                className="text-5xl md:text-6xl font-bold mb-6 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                Technical Architecture
              </motion.h2>
              <motion.p
                className="text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.2 }}
              >
                A decentralized prediction market powered by smart pricing
                algorithms, encryption, and AI verification
              </motion.p>
            </div>

            {/* Architecture Flow */}
            <div className="grid gap-6 mb-16">
              {[
                {
                  icon: Users,
                  title: "1. Market Creation",
                  description:
                    "Anyone can create a prediction market with a claim statement and supporting evidence",
                  tech: "Smart Contracts • Automated Pricing • Decentralized Storage",
                  color: "primary",
                },
                {
                  icon: TrendingUp,
                  title: "2. Dynamic Trading",
                  description:
                    "Buy YES/NO shares with intelligent price discovery. Prices adjust based on market confidence.",
                  tech: "Smart Pricing Algorithm • Real-time Probabilities",
                  color: "accent",
                },
                {
                  icon: Lock,
                  title: "3. Privacy Protection",
                  description:
                    "Submit early resolution evidence with encryption. Only the verification system can decrypt.",
                  tech: "End-to-End Encryption • Secure Key Management • Privacy First",
                  color: "warning",
                },
                {
                  icon: Brain,
                  title: "4. AI Verification",
                  description:
                    "AI analyzes evidence and resolves markets when confidence reaches 90% or higher.",
                  tech: "Advanced AI • Automated Resolution • Transparent Verification",
                  color: "success",
                },
                {
                  icon: FileCheck,
                  title: "5. Redemption",
                  description:
                    "Winners redeem shares 1:1 for tokens. Losers receive nothing. All transparent and automated.",
                  tech: "Smart Contract Payouts • Instant Settlement",
                  color: "primary",
                },
              ].map((step, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: i % 2 === 0 ? -60 : 60 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{
                    duration: 0.8,
                    delay: i * 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <motion.div
                    className="p-8  group cursor-pointer relative overflow-hidden"
                    whileHover={{ scale: 1.02, y: -5 }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  >
                    <motion.div
                      className={`absolute inset-0 bg-gradient-to-r from-${step.color}/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity`}
                    />
                    <div className="flex items-start gap-6 relative z-10">
                      <motion.div
                        className={`p-4 -glow`}
                        whileHover={{ rotate: 360, scale: 1.1 }}
                        transition={{ duration: 0.6 }}
                      >
                        <step.icon className={`h-10 w-10 text-${step.color}`} />
                      </motion.div>
                      <div className="flex-1">
                        <h3 className="text-2xl font-bold mb-3 text-foreground group-hover:text-primary transition-colors">
                          {step.title}
                        </h3>
                        <p className="text-muted-foreground text-lg mb-4">
                          {step.description}
                        </p>
                        <div className="inline-block px-4 py-2 rounded-full">
                          <code className="text-xs text-primary/80">
                            {step.tech}
                          </code>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              ))}
            </div>

            {/* Tech Stack */}
            <motion.div
              className="p-10  relative overflow-hidden"
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.8 }}
            >
              <motion.div
                className="absolute inset-0 bg-gradient-to-br from-primary/10 via-accent/10 to-success/10"
                animate={{
                  opacity: [0.3, 0.6, 0.3],
                }}
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <h3 className="text-3xl font-bold text-center mb-12 gradient-text relative z-10">
                Powered By Modern Web3 Stack
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 relative z-10">
                {[
                  {
                    name: "Blockchain",
                    desc: "Decentralized ledger",
                    icon: Shield,
                  },
                  { name: "Storage", desc: "Decentralized data", icon: Lock },
                  {
                    name: "Encryption",
                    desc: "Privacy protection",
                    icon: Lock,
                  },
                  { name: "AI", desc: "Smart verification", icon: Brain },
                  { name: "Database", desc: "Fast indexing", icon: FileCheck },
                  { name: "Web Framework", desc: "Modern UI", icon: Zap },
                  { name: "TypeScript", desc: "Type safety", icon: Zap },
                  {
                    name: "Smart Contracts",
                    desc: "Automated logic",
                    icon: FileCheck,
                  },
                ].map((tech, i) => (
                  <motion.div
                    key={i}
                    className="text-center p-6  group cursor-pointer"
                    initial={{ opacity: 0, scale: 0.8, y: 20 }}
                    whileInView={{ opacity: 1, scale: 1, y: 0 }}
                    viewport={{ once: true, margin: "-50px" }}
                    transition={{ duration: 0.5, delay: i * 0.05 }}
                    whileHover={{ scale: 1.1, y: -8 }}
                  >
                    <motion.div
                      animate={{ y: [0, -20, 0] }}
                      transition={{
                        duration: 4,
                        repeat: Infinity,
                        ease: "easeInOut",
                        delay: i * 0.1,
                      }}
                    >
                      <tech.icon className="h-8 w-8 text-primary mx-auto mb-3" />
                    </motion.div>
                    <div className="font-semibold text-foreground mb-1">
                      {tech.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {tech.desc}
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 px-6 lg:px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-20">
              <motion.h2
                className="text-5xl md:text-6xl font-bold mb-6 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                Why Aletheia?
              </motion.h2>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  icon: Shield,
                  title: "Trustless Verification",
                  description:
                    "All markets resolved on-chain by AI oracle. No human bias, no manipulation.",
                  color: "primary",
                },
                {
                  icon: Lock,
                  title: "Privacy-First",
                  description:
                    "Strong encryption ensures only authorized parties can access sensitive evidence.",
                  color: "accent",
                },
                {
                  icon: TrendingUp,
                  title: "Fair Price Discovery",
                  description:
                    "Smart pricing algorithm ensures accurate probability-based pricing for all participants.",
                  color: "success",
                },
              ].map((feature, i) => (
                <motion.div
                  key={i}
                  className="p-10  group cursor-pointer relative overflow-hidden"
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.8, delay: i * 0.15 }}
                  whileHover={{ scale: 1.05, y: -8 }}
                >
                  <motion.div
                    className={`absolute inset-0 bg-gradient-to-br from-${feature.color}/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity`}
                  />
                  <motion.div
                    animate={{ y: [0, -20, 0] }}
                    transition={{
                      duration: 4,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: i * 0.2,
                    }}
                    className="relative z-10"
                  >
                    <feature.icon
                      className={`h-14 w-14 text-${feature.color} mb-6`}
                    />
                  </motion.div>
                  <h3 className="text-2xl font-bold text-foreground mb-4 relative z-10">
                    {feature.title}
                  </h3>
                  <p className="text-muted-foreground text-lg relative z-10">
                    {feature.description}
                  </p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* How Trading Works Section */}
      <section className="py-24 px-6 lg:px-8 relative bg-gradient-to-b from-transparent via-primary/5 to-transparent">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-20">
              <motion.h2
                className="text-5xl md:text-6xl font-bold mb-6 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                How YES/NO Trading Works
              </motion.h2>
              <motion.p
                className="text-xl text-muted-foreground max-w-3xl mx-auto"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.2 }}
              >
                Trade on the future by buying YES or NO shares. Prices reflect
                market probability.
              </motion.p>
            </div>

            {/* Trading Example */}
            <motion.div
              className="p-10  mb-12"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.8 }}
            >
              <div className="grid md:grid-cols-2 gap-8 mb-8">
                <motion.div
                  className="p-8  border-2 border-success/30"
                  whileHover={{
                    scale: 1.03,
                    borderColor: "rgba(34, 197, 94, 0.5)",
                  }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-3xl font-bold text-success">YES</h3>
                    <div className="text-right">
                      <div className="text-4xl font-bold text-success">68%</div>
                      <div className="text-sm text-muted-foreground">
                        Current Price
                      </div>
                    </div>
                  </div>
                  <p className="text-foreground/80 mb-4">
                    Buy YES shares if you believe the statement will come true.
                  </p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Cost per share:
                      </span>
                      <span className="text-foreground font-semibold">
                        0.68 SUI
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">If correct:</span>
                      <span className="text-success font-semibold">
                        1.00 SUI
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Potential profit:
                      </span>
                      <span className="text-success font-semibold">
                        +47% (0.32 SUI)
                      </span>
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  className="p-8  border-2 border-destructive/30"
                  whileHover={{
                    scale: 1.03,
                    borderColor: "rgba(239, 68, 68, 0.5)",
                  }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-3xl font-bold text-destructive">NO</h3>
                    <div className="text-right">
                      <div className="text-4xl font-bold text-destructive">
                        32%
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Current Price
                      </div>
                    </div>
                  </div>
                  <p className="text-foreground/80 mb-4">
                    Buy NO shares if you believe the statement will NOT come
                    true.
                  </p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Cost per share:
                      </span>
                      <span className="text-foreground font-semibold">
                        0.32 SUI
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">If correct:</span>
                      <span className="text-success font-semibold">
                        1.00 SUI
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Potential profit:
                      </span>
                      <span className="text-success font-semibold">
                        +213% (0.68 SUI)
                      </span>
                    </div>
                  </div>
                </motion.div>
              </div>

              <motion.div
                className="text-center p-6 "
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.3 }}
              >
                <p className="text-lg text-foreground/90 mb-2">
                  <span className="font-semibold text-primary">
                    Key Insight:
                  </span>{" "}
                  Prices always add up to 100%
                </p>
                <p className="text-sm text-muted-foreground">
                  The market automatically adjusts prices based on supply and
                  demand. Early traders get better prices!
                </p>
              </motion.div>
            </motion.div>

            {/* Market Mechanics */}
            <div className="grid md:grid-cols-2 gap-8">
              {[
                {
                  title: "Dynamic Pricing",
                  description:
                    "Prices automatically adjust based on trades. More YES buyers = higher YES price. Our smart algorithm ensures fair pricing for all.",
                  icon: TrendingUp,
                },
                {
                  title: "Instant Settlement",
                  description:
                    "When markets resolve, winning shares automatically redeem for 1 token each. Losing shares become worthless. All automated, no intermediaries.",
                  icon: Zap,
                },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  className="p-8 "
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6, delay: i * 0.2 }}
                  whileHover={{ scale: 1.03, y: -5 }}
                >
                  <item.icon className="h-12 w-12 text-primary mb-4" />
                  <h3 className="text-2xl font-bold text-foreground mb-3">
                    {item.title}
                  </h3>
                  <p className="text-muted-foreground">{item.description}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Market Examples Section */}
      <section className="py-24 px-6 lg:px-8 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-20">
              <motion.h2
                className="text-5xl md:text-6xl font-bold mb-6 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                What Can You Predict?
              </motion.h2>
              <motion.p
                className="text-xl text-muted-foreground max-w-3xl mx-auto"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.2 }}
              >
                Create markets on any future event that can be objectively
                verified
              </motion.p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  category: "Technology",
                  examples: [
                    "Will GPT-5 be released in 2025?",
                    "Will Bitcoin reach $100k in Q1 2025?",
                    "Will Apple announce AR glasses?",
                  ],
                  icon: Zap,
                  color: "primary",
                },
                {
                  category: "Sports",
                  examples: [
                    "Will Team X win the championship?",
                    "Will Player Y score 30+ goals?",
                    "Will the Olympics break attendance records?",
                  ],
                  icon: TrendingUp,
                  color: "accent",
                },
                {
                  category: "Science",
                  examples: [
                    "Will a major breakthrough in fusion be announced?",
                    "Will climate targets be met?",
                    "Will a new COVID variant emerge?",
                  ],
                  icon: Brain,
                  color: "success",
                },
              ].map((category, i) => (
                <motion.div
                  key={i}
                  className="p-8 "
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6, delay: i * 0.15 }}
                  whileHover={{ scale: 1.05, y: -8 }}
                >
                  <div className="flex items-center gap-3 mb-6">
                    <category.icon
                      className={`h-8 w-8 text-${category.color}`}
                    />
                    <h3 className="text-2xl font-bold text-foreground">
                      {category.category}
                    </h3>
                  </div>
                  <ul className="space-y-3">
                    {category.examples.map((example, j) => (
                      <motion.li
                        key={j}
                        className="flex items-start gap-2 text-muted-foreground"
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: i * 0.15 + j * 0.1 }}
                      >
                        <span className="text-primary mt-1">•</span>
                        <span>{example}</span>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* How to Participate Section */}
      <section className="py-24 px-6 lg:px-8 relative bg-gradient-to-b from-transparent via-accent/5 to-transparent">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-20">
              <motion.h2
                className="text-5xl md:text-6xl font-bold mb-6 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                Get Started in 3 Steps
              </motion.h2>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  step: "1",
                  title: "Connect Wallet",
                  description:
                    "Connect your digital wallet. No account creation needed - everything is secure and decentralized.",
                  icon: Wallet,
                },
                {
                  step: "2",
                  title: "Browse Markets",
                  description:
                    "Explore active prediction markets. Check probabilities, trading volume, and resolution dates.",
                  icon: TrendingUp,
                },
                {
                  step: "3",
                  title: "Trade & Earn",
                  description:
                    "Buy YES or NO shares with tokens. When the market resolves, winning shares redeem for 1 token each.",
                  icon: Zap,
                },
              ].map((step, i) => (
                <motion.div
                  key={i}
                  className="relative"
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6, delay: i * 0.2 }}
                >
                  <motion.div
                    className="p-8  h-full"
                    whileHover={{ scale: 1.05, y: -8 }}
                  >
                    <div className="flex items-center gap-4 mb-6">
                      <div className="w-16 h-16 rounded-full flex items-center justify-center border-2 border-primary/30">
                        <span className="text-3xl font-bold text-primary">
                          {step.step}
                        </span>
                      </div>
                      <step.icon className="h-10 w-10 text-primary" />
                    </div>
                    <h3 className="text-2xl font-bold text-foreground mb-4">
                      {step.title}
                    </h3>
                    <p className="text-muted-foreground text-lg">
                      {step.description}
                    </p>
                  </motion.div>
                </motion.div>
              ))}
            </div>

            <motion.div
              className="mt-16 p-8  text-center"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.8, delay: 0.6 }}
            >
              <h3 className="text-2xl font-bold text-foreground mb-4">
                Need tokens?
              </h3>
              <p className="text-muted-foreground mb-6">
                Get tokens from exchanges like Binance, Coinbase, or KuCoin.
                Transfer to your wallet to start trading.
              </p>
              {/* COMMENTED OUT - /buy-sui page temporarily disabled */}
              {/* <Link href="/buy-sui">
                <Button variant="outline" size="lg" className="gap-2">
                  View Exchange Guide
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </Link> */}
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6 lg:px-8 relative mb-20">
        <motion.div
          className="max-w-4xl mx-auto text-center-glow p-16  relative overflow-hidden"
          initial={{ opacity: 0, scale: 0.9, y: 40 }}
          whileInView={{ opacity: 1, scale: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8 }}
        >
          <motion.div
            className="absolute inset-0 bg-gradient-to-br from-primary/20 via-accent/20 to-success/20"
            animate={{
              opacity: [0.3, 0.6, 0.3],
              scale: [1, 1.1, 1],
            }}
            transition={{
              duration: 5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
          <div className="relative z-10">
            <motion.div
              animate={{
                rotate: [0, 10, -10, 0],
                scale: [1, 1.1, 1],
              }}
              transition={{
                duration: 6,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="mb-8"
            >
              <EyeOfHorusIcon className="h-20 w-20 text-primary mx-auto" />
            </motion.div>
            <h2 className="text-4xl md:text-5xl font-bold mb-6 gradient-text">
              Ready to Reveal the Truth?
            </h2>
            <p className="text-xl md:text-2xl text-muted-foreground mb-10 max-w-2xl mx-auto">
              Join the decentralized prediction market where truth emerges
              through wisdom, not authority.
            </p>
            <Link href="/">
              <motion.div
                whileHover={{ scale: 1.05, y: -3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 10 }}
              >
                <Button
                  size="lg"
                  className="bg-primary hover:bg-primary/90 text-primary-foreground px-12 py-8 text-xl font-semibold  shadow-2xl shadow-primary/30"
                >
                  Launch App
                  <ArrowRight className="ml-3 h-6 w-6" />
                </Button>
              </motion.div>
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 py-16 px-6 lg:px-8 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto text-center">
          <motion.div
            className="flex items-center justify-center gap-3 mb-6"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <EyeOfHorusIcon className="h-7 w-7 text-primary" />
            <span className="text-2xl font-bold gradient-text">Aletheia</span>
          </motion.div>
          <motion.p
            className="mb-3 text-muted-foreground text-lg"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <span className="text-primary greek-text" lang="el">
              ἀλήθεια
            </span>{" "}
            • Truth through collective wisdom
          </motion.p>
          <motion.p
            className="text-sm text-muted-foreground/60"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
          >
            Built with blockchain, decentralized storage, encryption, and AI
          </motion.p>
        </div>
      </footer>
    </main>
  );
}
