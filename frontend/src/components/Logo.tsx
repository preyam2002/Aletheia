"use client";

import { motion } from "framer-motion";
import { Eye } from "lucide-react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  animated?: boolean;
  showText?: boolean;
}

export function Logo({ size = "md", animated = true, showText = true }: LogoProps) {
  const sizeClasses = {
    sm: "h-6 w-6",
    md: "h-10 w-10",
    lg: "h-16 w-16",
  };

  const textSizes = {
    sm: "text-lg",
    md: "text-2xl",
    lg: "text-4xl",
  };

  const logoVariants = {
    hidden: { opacity: 0, scale: 0.5, rotate: -180 },
    visible: {
      opacity: 1,
      scale: 1,
      rotate: 0,
      transition: {
        type: "spring" as any,
        stiffness: 200,
        damping: 15,
        duration: 0.6,
      },
    },
  };

  const glowVariants = {
    initial: { scale: 1, opacity: 0.5 },
    animate: {
      scale: [1, 1.3, 1],
      opacity: [0.5, 0.8, 0.5],
      transition: {
        duration: 3,
        repeat: Infinity,
        ease: "easeInOut" as any,
      },
    },
  };

  return (
    <div className="flex items-center gap-3">
      <div className="relative">
        {/* Animated Glow */}
        {animated && (
          <motion.div
            className="absolute inset-0 bg-cyan-400/20 blur-xl rounded-full"
            variants={glowVariants}
            initial="initial"
            animate="animate"
          />
        )}

        {/* Eye Icon */}
        <motion.div
          variants={animated ? logoVariants : undefined}
          initial={animated ? "hidden" : undefined}
          animate={animated ? "visible" : undefined}
          whileHover={animated ? { scale: 1.1, rotate: 5 } : undefined}
          transition={animated ? { duration: 0.2 } : undefined}
          className="relative"
        >
          <Eye className={`${sizeClasses[size]} text-cyan-400 drop-shadow-[0_0_10px_rgba(0,255,255,0.8)]`} strokeWidth={1.5} />
        </motion.div>
      </div>

      {/* Text */}
      {showText && (
        <motion.span
          initial={animated ? { opacity: 0, x: -10 } : undefined}
          animate={animated ? { opacity: 1, x: 0 } : undefined}
          transition={animated ? { delay: 0.3, duration: 0.5 } : undefined}
          className={`cyber-title ${textSizes[size]} text-cyan-400 neon-text`}
        >
          ALETHEIA
        </motion.span>
      )}
    </div>
  );
}
