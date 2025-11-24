"use client";

import { usePathname } from "next/navigation";
import { WalletButton } from "@/components/WalletButton";
// import Link from "next/link";
// import { ExternalLink } from "lucide-react";

// Route to title mapping
const routeTitles: Record<string, { title: string; subtitle?: string }> = {
  "/": { title: "Aletheia", subtitle: "Truth Unveiled" },
  "/markets": { title: "Markets", subtitle: "Explore prediction markets" },
  "/traders": {
    title: "Traders",
    subtitle: "Top traders and their performance",
  },
  "/discover": { title: "Discover", subtitle: "Find new markets" },
  "/feed": { title: "Activity Feed", subtitle: "Recent market activity" },
  "/portfolio": {
    title: "My Portfolio",
    subtitle: "Track your positions and performance",
  },
  "/social": { title: "Social", subtitle: "Connect with other traders" },
  // "/resolutions": {
  //   title: "Resolutions",
  //   subtitle: "Market resolutions and outcomes",
  // }, // Removed from UI
  "/leaderboard": { title: "Leaderboard", subtitle: "Top performers" },
  "/create-market": {
    title: "Create Market",
    subtitle: "Start a new prediction market",
  },
  "/earnings": { title: "My Earnings", subtitle: "View your earnings" },
  "/buy-sui": { title: "Buy Tokens", subtitle: "Purchase SUI tokens" },
  "/admin": { title: "Admin Panel", subtitle: "Administrative controls" },
  "/admin/dashboard": {
    title: "Admin Dashboard",
    subtitle: "System overview and controls",
  },
  "/admin/resolutions": {
    title: "Admin Resolutions",
    subtitle: "Manage market resolutions",
  },
  "/admin/oracles": {
    title: "Admin Oracles",
    subtitle: "Manage oracle accounts",
  },
  "/market/[marketId]": {
    title: "Market Analysis",
    subtitle: "Detailed market insights and charts",
  },
  "/trader/[address]": {
    title: "Trader Profile",
    subtitle: "View trader statistics and activity",
  },
  "/profile/[address]": {
    title: "Profile",
    subtitle: "User profile and trading history",
  },
};

export function Header() {
  const pathname = usePathname();
  const showHeader = pathname !== "/";

  if (!showHeader) {
    return null;
  }

  // Get title from route mapping, handling dynamic routes
  let routeInfo = routeTitles[pathname];

  // Handle dynamic routes
  if (!routeInfo) {
    if (pathname.startsWith("/market/")) {
      routeInfo = routeTitles["/market/[marketId]"];
    } else if (pathname.startsWith("/trader/")) {
      routeInfo = routeTitles["/trader/[address]"];
    } else if (pathname.startsWith("/profile/")) {
      routeInfo = routeTitles["/profile/[address]"];
    }
  }

  const displayTitle = routeInfo?.title;
  const displaySubtitle = routeInfo?.subtitle;

  return (
    <header className="fixed top-0 left-20 right-0 lg:left-64 z-30 bg-background box-border -ml-[2px] lg:-ml-[2px] overflow-hidden">
      <div className="flex items-center justify-between px-3 sm:px-4 md:px-6 h-14 sm:h-16 lg:h-20 gap-2 box-border border-b-2 border-foreground/90 min-w-0">
        {/* Title */}
        {displayTitle && (
          <div className="flex-1 min-w-0 overflow-hidden">
            <h1 className="text-base sm:text-xl md:text-2xl lg:text-3xl font-bold text-foreground/90 truncate">
              {displayTitle}
            </h1>
            {displaySubtitle && (
              <p className="hidden sm:block text-xs md:text-sm text-muted-foreground/90 font-semibold truncate">
                {displaySubtitle}
              </p>
            )}
          </div>
        )}

        {/* Wallet Button */}
        <div className="flex items-center flex-shrink-0 gap-1.5 min-w-0">
          {/* <Link
            href="https://faucet.sui.io/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:flex items-center gap-1 px-1.5 py-1 border-2 border-foreground/60 hover:border-foreground/90 bg-background hover:bg-foreground/5 transition-all brutalist-mono text-[9px] uppercase whitespace-nowrap flex-shrink-0"
            title="Request testnet SUI from faucet"
          >
            <span className="opacity-80">Get SUI</span>
            <ExternalLink className="h-2.5 w-2.5 opacity-60 flex-shrink-0" />
          </Link> */}
          <div className="flex-shrink-0">
            <WalletButton />
          </div>
        </div>
      </div>
    </header>
  );
}
