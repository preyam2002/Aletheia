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
  UserSearch,
  Rss,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useActivityNotifications } from "@/hooks/useActivityNotifications";
import { EyeOfHorusIcon } from "@/components/Logo";
import { useAdmin } from "@/contexts/AdminContext";

type NavigationItem = {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  badge?: string | number;
};

const navigation: NavigationItem[] = [
  { name: "Markets", href: "/markets", icon: Home },
  {
    name: "Create Market",
    href: "/create-market",
    icon: PlusCircle,
    adminOnly: true,
  },
  { name: "Discover", href: "/discover", icon: Search },
  { name: "Activity Feed", href: "/feed", icon: Rss },
  { name: "Traders", href: "/traders", icon: UserSearch },
  { name: "Social", href: "/social", icon: Users },
  // { name: "Resolutions", href: "/resolutions", icon: Scale }, // Removed from UI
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
  // { name: "Buy Tokens", href: "/buy-sui", icon: CreditCard }, // COMMENTED OUT - /buy-sui page temporarily disabled
  { name: "Admin Panel", href: "/admin", icon: Shield, adminOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const { unreadCount } = useActivityNotifications();
  const { isAdmin } = useAdmin();

  // Filter navigation based on admin status
  const filteredNavigation = navigation.filter((item) => {
    // If item requires admin access, only show to admins
    if (item.adminOnly) {
      return isAdmin;
    }
    return true;
  });

  return (
    <>
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 h-full bg-background z-40",
          "w-20 lg:w-64",
          "border-r-2 border-foreground/90"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo Header */}
          <div className="flex items-center justify-center lg:justify-start pl-3 sm:pl-4 md:pl-6 pr-2 h-14 sm:h-16 lg:h-20 border-b-2 border-foreground/90 box-border">
            <Link href="/" className="flex gap-3 items-center justify-center lg:justify-start hover:opacity-80 transition-opacity">
              <div className="h-8 w-8 sm:h-10 sm:w-10 lg:h-12 lg:w-12 flex-shrink-0 flex items-center justify-center overflow-visible">
                <EyeOfHorusIcon className="h-8 w-8 sm:h-10 sm:w-10 lg:h-12 lg:w-12 block" />
              </div>
              <div className="flex-col justify-center hidden lg:flex">
                <h2 className="text-lg font-bold text-foreground/90 leading-none m-0 p-0">
                  Aletheia
                </h2>
                <p className="text-xs font-semibold text-foreground/90 mt-1 m-0 p-0">
                  Prediction Markets
                </p>
              </div>
            </Link>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 p-0 overflow-y-auto">
            {filteredNavigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  title={item.name}
                  className={cn(
                    "flex items-center gap-3 border-b-2 border-foreground/90 transition-all duration-150 text-xs font-bold",
                    "px-0 justify-center lg:px-6 lg:justify-start",
                    "py-4",
                    isActive
                      ? "bg-foreground/90 text-background"
                      : "bg-background text-foreground/90 hover:bg-foreground/90 hover:text-background"
                  )}
                >
                  <item.icon className="h-5 w-5 lg:h-4 lg:w-4 flex-shrink-0" />
                  <span className="hidden lg:inline">{item.name}</span>
                  {"badge" in item && item.badge && (
                    <Badge
                      variant="secondary"
                      className="h-5 px-2 text-xs ml-auto hidden lg:flex"
                    >
                      {item.badge}
                    </Badge>
                  )}
                  {item.href === "/feed" && unreadCount > 0 && (
                    <Badge
                      variant="destructive"
                      className="h-5 min-w-[20px] px-1 text-xs ml-auto hidden lg:flex"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Badge>
                  )}
                  {isActive && !item.badge && (
                    <span className="ml-auto hidden lg:inline">→</span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Footer Info */}
          <div className="p-4 lg:p-6 space-y-4">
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
      </aside>
    </>
  );
}
