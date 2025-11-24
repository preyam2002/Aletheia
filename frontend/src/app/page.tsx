"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { WalletButton } from "@/components/WalletButton";
import { Button } from "@/components/ui/button";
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
  Wallet,
  ChevronDown,
  // ExternalLink,
} from "lucide-react";
import { EyeOfHorusIcon } from "@/components/Logo";
import { useRef } from "react";

export default function LandingPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const springConfig = { stiffness: 100, damping: 30, restDelta: 0.001 };
  const smoothProgress = useSpring(scrollYProgress, springConfig);

  const handleSmoothScroll = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    const element = document.getElementById(targetId);
    if (element) {
      const offset = 80; // Offset for fixed header if needed
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - offset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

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
      className="min-h-screen bg-background overflow-x-hidden relative"
    >
      {/* Animated background gradient orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <motion.div
          className="absolute top-0 left-1/4 w-[500px] h-[500px] md:w-[600px] md:h-[600px] rounded-full blur-3xl opacity-[0.15]"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--primary)) 0%, transparent 70%)",
          }}
          animate={{
            scale: [1, 1.2, 1],
            x: [0, 80, 0],
            y: [0, 40, 0],
          }}
          transition={{
            duration: 20,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
        <motion.div
          className="absolute bottom-0 right-1/4 w-[600px] h-[600px] md:w-[800px] md:h-[800px] rounded-full blur-3xl opacity-[0.15]"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--accent)) 0%, transparent 70%)",
          }}
          animate={{
            scale: [1.2, 1, 1.2],
            x: [0, -80, 0],
            y: [0, -40, 0],
          }}
          transition={{
            duration: 25,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 w-[400px] h-[400px] md:w-[500px] md:h-[500px] rounded-full blur-3xl opacity-[0.08]"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--success)) 0%, transparent 70%)",
            transform: "translate(-50%, -50%)",
          }}
          animate={{
            scale: [1, 1.4, 1],
            rotate: [0, 180, 360],
          }}
          transition={{
            duration: 30,
            repeat: Infinity,
            ease: "linear",
          }}
        />
      </div>

      {/* Wallet Button */}
      <div className="fixed top-4 right-4 z-50 flex items-center gap-1.5">
        {/* <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <Link
            href="https://faucet.sui.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:flex items-center gap-1 px-1.5 py-1 border-2 border-foreground/60 hover:border-foreground/90 bg-background hover:bg-foreground/5 transition-all brutalist-mono text-[9px] uppercase whitespace-nowrap"
            title="Request testnet SUI from faucet"
          >
            <span className="opacity-80">Get SUI</span>
            <ExternalLink className="h-2.5 w-2.5 opacity-60 flex-shrink-0" />
          </Link>
        </motion.div> */}
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <WalletButton />
        </motion.div>
      </div>

      {/* Hero Section */}
      <section className="relative pt-24 md:pt-32 pb-20 md:pb-28 px-6 lg:px-8 min-h-[85vh] flex items-center z-10">
        <motion.div
          className="max-w-6xl mx-auto text-center relative w-full"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Logo with 3D effect */}
          <motion.div
            variants={logoVariants}
            className="mb-8 md:mb-12 flex justify-center perspective-1000"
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
              <div className="relative-glow p-8 md:p-10">
                <EyeOfHorusIcon className="h-32 w-32 md:h-40 md:w-40 text-primary" />
              </div>
            </motion.div>
          </motion.div>

          <motion.div variants={itemVariants} className="mb-8 md:mb-10">
            <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl brutalist-title mb-4 md:mb-6 text-reveal leading-tight">
              ALETHEIA
            </h1>
            <motion.p
              className="text-xl sm:text-2xl md:text-3xl brutalist-mono font-bold uppercase tracking-wider"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.8 }}
            >
              <span
                className="inline-block border-4 border-foreground bg-foreground text-background px-3 py-1 greek-text mb-2 md:mb-0"
                lang="el"
              >
                ἀλήθεια
              </span>{" "}
              <span className="hidden sm:inline">•</span>{" "}
              <span className="block sm:inline mt-2 sm:mt-0">TRUTH UNVEILED</span>
            </motion.p>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="border-4 md:border-8 border-foreground bg-foreground text-background p-5 md:p-6 mb-10 md:mb-12 max-w-4xl mx-auto"
          >
            <p className="text-base sm:text-lg md:text-xl brutalist-mono uppercase font-bold leading-relaxed">
              A DECENTRALIZED PREDICTION MARKET WHERE TRUTH EMERGES THROUGH
              COLLECTIVE WISDOM, SECURED BY AI VERIFICATION AND ENCRYPTED EVIDENCE.
            </p>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row gap-4 justify-center items-center"
          >
            <Link href="/markets" className="w-full sm:w-auto">
              <motion.div
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 10 }}
                className="w-full sm:w-auto"
              >
                <Button
                  size="lg"
                  className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground px-8 md:px-10 py-6 md:py-7 text-base md:text-lg font-semibold shadow-lg shadow-primary/20 transition-all"
                >
                  Explore Markets
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </motion.div>
            </Link>
            <a 
              href="#architecture"
              onClick={(e) => handleSmoothScroll(e, "architecture")}
              className="w-full sm:w-auto"
            >
              <motion.div
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 10 }}
                className="w-full sm:w-auto"
              >
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto border-2 border-primary/30 text-foreground hover:bg-primary/10 hover:border-primary/50 px-8 md:px-10 py-6 md:py-7 text-base md:text-lg font-semibold transition-all"
                >
                  Learn How It Works
                </Button>
              </motion.div>
            </a>
          </motion.div>

        </motion.div>
      </section>

      {/* Philosophy Section */}
      <section className="py-12 md:py-20 px-6 lg:px-8 relative z-10">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="text-center"
          >
            <motion.p
              className="text-base sm:text-lg md:text-xl text-muted-foreground leading-relaxed"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              Unlike static truth, Aletheia represents truth as an{" "}
              <span className="text-foreground font-bold border-b-2 border-primary/50">
                ongoing process of unveiling
              </span>{" "}
              through collective wisdom and transparent verification.
            </motion.p>
          </motion.div>
        </div>
      </section>

      {/* Architecture Section */}
      <section id="architecture" className="py-12 md:py-20 px-6 lg:px-8 relative z-10">
        <div className="max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8 }}
          >
            <div className="text-center mb-12 md:mb-16">
              <motion.h2
                className="text-3xl sm:text-4xl md:text-5xl font-bold mb-3 md:mb-4 gradient-text"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                How It Works
              </motion.h2>
              <motion.p
                className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.2 }}
              >
                A simple, secure process from market creation to resolution
              </motion.p>
            </div>

            {/* Architecture Flow */}
            <div className="space-y-4 md:space-y-6">
              {[
                {
                  icon: Users,
                  title: "Create Markets",
                  description: "Anyone can create prediction markets with claim statements. Set your question and let the wisdom of the crowd determine the outcome.",
                  step: "01",
                },
                {
                  icon: TrendingUp,
                  title: "Trade Shares",
                  description: "Buy YES or NO shares with dynamic pricing based on market confidence. Prices adjust in real-time as traders participate.",
                  step: "02",
                },
                {
                  icon: Lock,
                  title: "Submit Evidence",
                  description: "Submit encrypted evidence for early resolution. Your submissions remain private until the market resolves.",
                  step: "03",
                },
                {
                  icon: Brain,
                  title: "AI Resolution",
                  description: "Our AI oracle verifies evidence and resolves markets automatically. Trustless, transparent, and secure.",
                  step: "04",
                },
                {
                  icon: FileCheck,
                  title: "Redeem Winnings",
                  description: "Winners redeem shares 1:1 for tokens. All automated and instant—no waiting, no intermediaries.",
                  step: "05",
                },
              ].map((step, i) => (
                <div key={i} className="relative">
                  <motion.div
                    initial={{ opacity: 0, x: -30 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-50px" }}
                    transition={{ duration: 0.6, delay: i * 0.1 }}
                    className="relative"
                  >
                    <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-6 p-5 md:p-6 border-2 border-foreground/20 bg-background/60 backdrop-blur-sm hover:border-primary/50 hover:bg-primary/5 transition-all group rounded-lg">
                      {/* Step Number */}
                      <div className="flex-shrink-0 flex items-center gap-4 sm:block">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-4 border-primary/30 bg-primary/10 flex items-center justify-center group-hover:border-primary group-hover:bg-primary/20 transition-all">
                          <span className="text-lg sm:text-xl font-bold text-primary">{step.step}</span>
                        </div>
                        {/* Icon - shown on mobile */}
                        <div className="sm:hidden w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-all">
                          <step.icon className="h-6 w-6 text-primary" />
                        </div>
                      </div>

                      {/* Icon - hidden on mobile */}
                      <div className="hidden sm:flex flex-shrink-0 mt-2">
                        <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-all">
                          <step.icon className="h-6 w-6 text-primary" />
                        </div>
                      </div>

                      {/* Content */}
                      <div className="flex-1 pt-0 sm:pt-1">
                        <h3 className="text-lg sm:text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors">
                          {step.title}
                        </h3>
                        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  </motion.div>

                  {/* Connector Arrow */}
                  {i < 4 && (
                    <motion.div
                      initial={{ opacity: 0, scaleY: 0 }}
                      whileInView={{ opacity: 1, scaleY: 1 }}
                      viewport={{ once: true, margin: "-50px" }}
                      transition={{ duration: 0.4, delay: i * 0.1 + 0.3 }}
                      className="flex justify-center py-2"
                    >
                      <ChevronDown className="h-5 w-5 sm:h-6 sm:w-6 text-primary/40" />
                    </motion.div>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-12 md:py-20 px-6 lg:px-8 relative z-10">
        <div className="max-w-5xl mx-auto">
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-6 md:gap-8">
            {[
              {
                icon: Shield,
                title: "Trustless",
                description: "AI oracle resolves markets on-chain",
              },
              {
                icon: Lock,
                title: "Private",
                description: "End-to-end encrypted evidence",
              },
              {
                icon: TrendingUp,
                title: "Fair Pricing",
                description: "Smart algorithm for accurate probabilities",
              },
            ].map((feature, i) => (
              <motion.div
                key={i}
                className="text-center p-6 border-2 border-foreground/10 bg-background/40 backdrop-blur-sm hover:border-primary/30 hover:bg-primary/5 transition-all rounded-lg"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                whileHover={{ y: -4, scale: 1.02 }}
              >
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 mb-4 group-hover:bg-primary/20 transition-colors">
                  <feature.icon className="h-7 w-7 text-primary" />
                </div>
                <h3 className="text-lg font-bold text-foreground mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How Trading Works Section */}
      <section className="py-12 md:py-20 px-6 lg:px-8 relative z-10 bg-gradient-to-b from-transparent via-primary/5 to-transparent">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10 md:mb-12">
            <motion.h2
              className="text-3xl sm:text-4xl md:text-5xl font-bold mb-3 md:mb-4 gradient-text"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              How Trading Works
            </motion.h2>
            <p className="text-base sm:text-lg text-muted-foreground">
              Buy YES or NO shares. Prices reflect market probability and adjust dynamically.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 md:gap-8">
            <motion.div
              className="p-6 md:p-8 border-4 border-success/30 bg-success/5 hover:border-success/50 hover:bg-success/10 transition-all rounded-lg"
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              whileHover={{ scale: 1.02, y: -4 }}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl sm:text-2xl font-bold text-success">YES</h3>
                <div className="text-right">
                  <div className="text-2xl sm:text-3xl font-bold text-success font-data">68%</div>
                </div>
              </div>
              <p className="text-sm sm:text-base text-muted-foreground mb-4 leading-relaxed">
                Buy YES if you believe the statement will come true.
              </p>
              <div className="text-xs sm:text-sm text-muted-foreground font-data">
                Cost: 0.68 SUI • If correct: 1.00 SUI
              </div>
            </motion.div>

            <motion.div
              className="p-6 md:p-8 border-4 border-destructive/30 bg-destructive/5 hover:border-destructive/50 hover:bg-destructive/10 transition-all rounded-lg"
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              whileHover={{ scale: 1.02, y: -4 }}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl sm:text-2xl font-bold text-destructive">NO</h3>
                <div className="text-right">
                  <div className="text-2xl sm:text-3xl font-bold text-destructive font-data">32%</div>
                </div>
              </div>
              <p className="text-sm sm:text-base text-muted-foreground mb-4 leading-relaxed">
                Buy NO if you believe the statement will NOT come true.
              </p>
              <div className="text-xs sm:text-sm text-muted-foreground font-data">
                Cost: 0.32 SUI • If correct: 1.00 SUI
              </div>
            </motion.div>
          </div>
        </div>
      </section>


      {/* How to Participate Section */}
      <section className="py-12 md:py-20 px-6 lg:px-8 relative z-10 bg-gradient-to-b from-transparent via-accent/5 to-transparent">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10 md:mb-12">
            <motion.h2
              className="text-3xl sm:text-4xl md:text-5xl font-bold mb-3 md:mb-4 gradient-text"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              Get Started
            </motion.h2>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-6 md:gap-8">
            {[
              {
                step: "1",
                title: "Connect Wallet",
                description: "Connect your wallet to start trading",
                icon: Wallet,
              },
              {
                step: "2",
                title: "Browse Markets",
                description: "Explore active prediction markets",
                icon: TrendingUp,
              },
              {
                step: "3",
                title: "Trade & Earn",
                description: "Buy shares and redeem when markets resolve",
                icon: Zap,
              },
            ].map((step, i) => (
              <motion.div
                key={i}
                className="text-center p-6 border-2 border-foreground/10 bg-background/40 backdrop-blur-sm hover:border-primary/30 hover:bg-primary/5 transition-all rounded-lg"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                whileHover={{ y: -4, scale: 1.02 }}
              >
                <div className="relative inline-flex items-center justify-center mb-4">
                  <div className="w-14 h-14 rounded-full flex items-center justify-center border-4 border-primary/30 bg-primary/10 group-hover:border-primary group-hover:bg-primary/20 transition-all">
                    <span className="text-lg font-bold text-primary">{step.step}</span>
                  </div>
                  <div className="absolute -top-1 -right-1">
                    <step.icon className="h-6 w-6 text-primary" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-foreground mb-2">{step.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-12 md:py-20 px-6 lg:px-8 relative z-10 mb-12 md:mb-20">
        <motion.div
          className="max-w-3xl mx-auto text-center p-8 md:p-12 relative overflow-hidden border-4 border-foreground/20 bg-background/60 backdrop-blur-sm rounded-lg"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8 }}
        >
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3 md:mb-4 gradient-text">
            Ready to Reveal the Truth?
          </h2>
          <p className="text-base sm:text-lg text-muted-foreground mb-6 md:mb-8 leading-relaxed">
            Join the decentralized prediction market where truth emerges through collective wisdom.
          </p>
          <Link href="/markets" className="inline-block">
            <motion.div
              whileHover={{ scale: 1.05, y: -3 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 10 }}
            >
              <Button
                size="lg"
                className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 md:px-10 py-5 md:py-6 text-base md:text-lg font-semibold shadow-lg shadow-primary/20"
              >
                Launch App
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </motion.div>
          </Link>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t-4 border-border/30 py-8 md:py-12 px-6 lg:px-8 backdrop-blur-xl bg-background/80 relative z-10">
        <div className="max-w-4xl mx-auto text-center">
          <div className="flex items-center justify-center gap-3 mb-3 md:mb-4">
            <EyeOfHorusIcon className="h-5 w-5 md:h-6 md:w-6 text-primary" />
            <span className="text-lg md:text-xl font-bold gradient-text">Aletheia</span>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground">
            <span className="text-primary greek-text" lang="el">
              ἀλήθεια
            </span>{" "}
            <span className="hidden sm:inline">•</span>{" "}
            <span className="block sm:inline">Truth through collective wisdom</span>
          </p>
        </div>
      </footer>
    </main>
  );
}
