"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  TrendingUp,
  BarChart3,
  Menu,
  X,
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion, AnimatePresence } from "framer-motion";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useActivityNotifications } from "@/hooks/useActivityNotifications";
import { EyeOfHorusIcon } from "@/components/Logo";

const navigation = [
  { name: "Markets", href: "/", icon: Home },
  {
    name: "Sealed Markets",
    href: "/sealed-markets",
    icon: Lock,
    badge: "Private",
  },
  { name: "Discover", href: "/discover", icon: Search },
  { name: "Activity Feed", href: "/feed", icon: Rss },
  { name: "Traders", href: "/traders", icon: UserSearch },
  { name: "Portfolio Tracker", href: "/portfolio-tracker", icon: Activity },
  { name: "Social", href: "/social", icon: Users },
  { name: "Resolutions", href: "/resolutions", icon: Scale },
  { name: "Leaderboard", href: "/leaderboard", icon: Trophy },
  { name: "Analytics", href: "/analytics", icon: LineChart },
  { name: "Referrals", href: "/referrals", icon: Gift },
  { name: "Create Market", href: "/create-market", icon: PlusCircle },
  { name: "Price Game", href: "/price-game", icon: Zap },
  { name: "Yield Vault", href: "/yield", icon: Sparkles },
  { name: "All Markets", href: "/markets", icon: BarChart3 },
  { name: "Data Marketplace", href: "/marketplace", icon: Database },
  { name: "My Earnings", href: "/earnings", icon: TrendingUp },
  { name: "Portfolio", href: "/portfolio", icon: Wallet },
  { name: "Buy Tokens", href: "/buy-sui", icon: CreditCard },
  { name: "Admin Panel", href: "/admin", icon: Shield },
];

export function Sidebar() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const { unreadCount } = useActivityNotifications();

  // Detect mobile screen size
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Close sidebar when route changes on mobile
  useEffect(() => {
    if (isMobile) {
      setIsOpen(false);
    }
  }, [pathname, isMobile]);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (isMobile && isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isMobile, isOpen]);

  return (
    <>
      {/* Hamburger Menu Button - Mobile Only */}
      {isMobile && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
        >
          <Button
            variant="ghost"
            size="icon"
            className="fixed top-4 left-4 z-50 lg:hidden border-4 border-foreground"
            onClick={() => setIsOpen(!isOpen)}
          >
            <AnimatePresence mode="wait">
              {isOpen ? (
                <motion.div
                  key="close"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.1 }}
                >
                  <X className="h-6 w-6" />
                </motion.div>
              ) : (
                <motion.div
                  key="menu"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.1 }}
                >
                  <Menu className="h-6 w-6" />
                </motion.div>
              )}
            </AnimatePresence>
          </Button>
        </motion.div>
      )}

      {/* Overlay - Mobile Only */}
      <AnimatePresence>
        {isMobile && isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-background/90 z-40 lg:hidden"
            onClick={() => setIsOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{
          x: isMobile && !isOpen ? -256 : 0,
        }}
        transition={{
          duration: 0.2,
          ease: "easeInOut",
        }}
        className={cn(
          "fixed left-0 top-0 h-full w-64 bg-background border-r-8 border-foreground z-40",
          "lg:translate-x-0"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo Header */}
          <div className="p-4 border-b-8 border-foreground">
            <div className="flex gap-3 items-center">
              <div className="h-16 w-16 flex-shrink-0 flex items-center justify-center overflow-visible">
                <EyeOfHorusIcon className="h-16 w-16 block" />
              </div>
              <div className="flex flex-col justify-center">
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
            {navigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-6 py-4 border-b-4 border-foreground transition-all duration-150 brutalist-mono text-xs font-bold uppercase",
                    isActive
                      ? "bg-foreground text-background"
                      : "bg-background text-foreground hover:bg-foreground hover:text-background"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.name}</span>
                  {item.badge && (
                    <Badge
                      variant="secondary"
                      className="ml-auto h-5 px-2 text-xs"
                    >
                      {item.badge}
                    </Badge>
                  )}
                  {item.href === "/feed" && unreadCount > 0 && (
                    <Badge
                      variant="destructive"
                      className="ml-auto h-5 min-w-[20px] px-1 text-xs"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Badge>
                  )}
                  {isActive && !item.badge && (
                    <span className="ml-auto">→</span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Footer Info */}
          <div className="p-6 border-t-8 border-foreground space-y-4">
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
