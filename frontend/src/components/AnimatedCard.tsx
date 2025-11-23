"use client";

import { motion } from "framer-motion";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ReactNode } from "react";
import Link from "next/link";

interface AnimatedCardProps {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
  hoverScale?: number;
  hoverY?: number;
  initialY?: number;
  duration?: number;
}

export function AnimatedCard({
  children,
  href,
  onClick,
  className = "",
  hoverScale = 1.02,
  hoverY = -4,
  initialY = 20,
  duration = 0.4,
}: AnimatedCardProps) {
  const motionProps = {
    initial: { opacity: 0, y: initialY },
    animate: { opacity: 1, y: 0 },
    transition: { duration, ease: [0.22, 1, 0.36, 1] as const },
    whileHover: {
      scale: hoverScale,
      y: hoverY,
      transition: { duration: 0.2, ease: "easeOut" as const }
    },
    whileTap: { scale: 0.98 },
    className: "cursor-pointer h-full",
  };

  const cardContent = (
    <Card
      className={`glassmorphic hover:border-primary/40 hover:shadow-lg transition-all duration-300 overflow-visible relative group h-full flex flex-col !bg-background/60 ${className}`}
      onClick={onClick}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/8 via-transparent to-accent/8 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
      <div className="absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent transform translate-y-0 group-hover:translate-y-full transition-transform duration-1000" />
      </div>
      {children}
    </Card>
  );

  if (href) {
    return (
      <Link href={href} className="h-full">
        <motion.div {...motionProps}>{cardContent}</motion.div>
      </Link>
    );
  }

  return <motion.div {...motionProps}>{cardContent}</motion.div>;
}

