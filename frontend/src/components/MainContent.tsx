"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface MainContentProps {
  children: React.ReactNode;
  className?: string;
}

export function MainContent({
  children,
  className,
}: MainContentProps) {
  const pathname = usePathname();
  const isLanding = pathname === "/";

  // Don't apply layout spacing on landing page
  if (isLanding) {
    return <>{children}</>;
  }

  return (
    <main
      className={cn(
        "ml-20 lg:ml-64",
        "pt-16 sm:pt-[4.5rem] lg:pt-[5.5rem]",
        "pb-20 sm:pb-8 lg:pb-8",
        "px-3 sm:px-4 md:px-8",
        className
      )}
    >
      {children}
    </main>
  );
}
