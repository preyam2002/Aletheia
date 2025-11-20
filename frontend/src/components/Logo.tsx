"use client";

import Image from "next/image";
import { useTheme } from "@/contexts/ThemeContext";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  animated?: boolean;
  showText?: boolean;
}

// Eye of Horus Image Component
export function EyeOfHorusIcon({ className }: { className?: string }) {
  const { theme } = useTheme();

  // Use black logo on dark backgrounds, white logo on light backgrounds
  const logoSrc =
    theme === "dark" ? "/logo-white-v2.png" : "/logo-black-v2.png";

  return (
    <Image
      src={logoSrc}
      alt="Eye of Horus"
      width={512}
      height={512}
      className={className}
      style={{ objectFit: "contain" }}
      unoptimized
    />
  );
}

export function Logo({
  size = "md",
  animated = true,
  showText = true,
}: LogoProps) {
  const sizeClasses = {
    sm: "h-10 w-10",
    md: "h-16 w-16",
    lg: "h-24 w-24",
  };

  const textSizes = {
    sm: "text-xl",
    md: "text-3xl",
    lg: "text-6xl",
  };

  return (
    <div className="flex items-center gap-4">
      {/* Eye of Horus Icon */}
      <EyeOfHorusIcon className={`${sizeClasses[size]}`} />

      {/* Text - Brutalist */}
      {showText && (
        <span className={`${textSizes[size]} brutalist-title`}>ALETHEIA</span>
      )}
    </div>
  );
}
