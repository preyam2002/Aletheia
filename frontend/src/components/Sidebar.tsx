"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  TrendingUp,
  BarChart3,
  Wallet,
  CreditCard,
  Database,
  Shield,
  PlusCircle,
  Zap,
  Sparkles,
  Search,
  Trophy,
  LineChart,
  Gift,
  Activity,
  Users,
  Scale,
  UserSearch,
  Rss,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useActivityNotifications } from "@/hooks/useActivityNotifications";
import { EyeOfHorusIcon } from "@/components/Logo";
import { useAdmin } from "@/contexts/AdminContext";

const navigation = [
  { name: "Markets", href: "/", icon: Home },
  { name: "Create Market", href: "/create-market", icon: PlusCircle, adminOnly: true },
  {
    name: "Sealed Markets",
    href: "/sealed-markets",
    icon: Lock,
    badge: "Private",
  },
  { name: "Discover", href: "/discover", icon: Search },
  { name: "Activity Feed", href: "/feed", icon: Rss },
  { name: "Traders", href: "/traders", icon: UserSearch },
  { name: "Social", href: "/social", icon: Users },
  { name: "Resolutions", href: "/resolutions", icon: Scale },
  { name: "Leaderboard", href: "/leaderboard", icon: Trophy },
  // { name: "Analytics", href: "/analytics", icon: LineChart },
  // { name: "Referrals", href: "/referrals", icon: Gift },
  // { name: "Price Game", href: "/price-game", icon: Zap }, // Removed - Price prediction removed
  // { name: "Yield Vault", href: "/yield", icon: Sparkles }, // Coming Soon
  // { name: "All Markets", href: "/markets", icon: BarChart3 }, // Redundant with Markets
  // { name: "Data Marketplace", href: "/marketplace", icon: Database }, // Not fully implemented
  // { name: "Portfolio Tracker", href: "/portfolio-tracker", icon: Activity }, // Redundant with Portfolio
  { name: "Portfolio", href: "/portfolio", icon: Wallet },
  { name: "My Earnings", href: "/earnings", icon: TrendingUp },
  { name: "Buy Tokens", href: "/buy-sui", icon: CreditCard },
  { name: "Admin Panel", href: "/admin", icon: Shield, adminOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const [isFullSize, setIsFullSize] = useState(false);
  const { unreadCount } = useActivityNotifications();
  const { isAdmin } = useAdmin();

  // Filter navigation based on admin status
  const filteredNavigation = navigation.filter(item => {
    // If item requires admin access, only show to admins
    if (item.adminOnly) {
      return isAdmin;
    }
    return true;
  });

  // Detect screen size - full sidebar on screens >= 1280px (xl breakpoint)
  useEffect(() => {
    const checkScreenSize = () => {
      setIsFullSize(window.innerWidth >= 1280);
    };

    checkScreenSize();
    window.addEventListener("resize", checkScreenSize);
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  return (
    <>
      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{
          width: isFullSize ? 256 : 80,
        }}
        transition={{
          duration: 0.2,
          ease: "easeInOut",
        }}
        className={cn(
          "fixed left-0 top-0 h-full bg-background border-r-8 border-foreground z-40"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo Header */}
          <div className="p-4 border-b-8 border-foreground">
            <div className="flex gap-3 items-center justify-center xl:justify-start">
              <div className="h-12 w-12 xl:h-16 xl:w-16 flex-shrink-0 flex items-center justify-center overflow-visible">
                <EyeOfHorusIcon className="h-12 w-12 xl:h-16 xl:w-16 block" />
              </div>
              <div className="flex-col justify-center hidden xl:flex">
                <h2 className="brutalist-title text-2xl leading-none m-0 p-0">
                  ALETHEIA
                </h2>
                <p className="brutalist-mono text-xs uppercase opacity-60 mt-1 m-0 p-0">
                  PREDICTION MARKETS
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 p-0 overflow-y-auto">
            {filteredNavigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  title={!isFullSize ? item.name : undefined}
                  className={cn(
                    "flex items-center gap-3 border-b-4 border-foreground transition-all duration-150 brutalist-mono text-xs font-bold uppercase",
                    "px-0 justify-center xl:px-6 xl:justify-start",
                    "py-4",
                    isActive
                      ? "bg-foreground text-background"
                      : "bg-background text-foreground hover:bg-foreground hover:text-background"
                  )}
                >
                  <item.icon className="h-5 w-5 xl:h-4 xl:w-4 flex-shrink-0" />
                  <span className="hidden xl:inline">{item.name}</span>
                  {item.badge && (
                    <Badge
                      variant="secondary"
                      className="h-5 px-2 text-xs ml-auto hidden xl:flex"
                    >
                      {item.badge}
                    </Badge>
                  )}
                  {item.href === "/feed" && unreadCount > 0 && (
                    <Badge
                      variant="destructive"
                      className="h-5 min-w-[20px] px-1 text-xs ml-auto hidden xl:flex"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Badge>
                  )}
                  {isActive && !item.badge && (
                    <span className="ml-auto hidden xl:inline">→</span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Footer Info */}
          <div className="p-4 xl:p-6 border-t-8 border-foreground space-y-4">
            {/* Theme Toggle */}
            <div className="flex justify-center">
              <ThemeToggle />
            </div>

            {/* <div className="brutalist-mono text-xs uppercase text-center space-y-2">
              <p className="flex items-center justify-center gap-2">
                <span>█</span> BLOCKCHAIN POWERED
              </p>
              <p className="flex items-center justify-center gap-2">
                <span>█</span> SMART PRICING
              </p>
            </div> */}
          </div>
        </div>
      </motion.aside>
    </>
  );
}
