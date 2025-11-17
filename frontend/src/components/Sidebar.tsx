'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, TrendingUp, BarChart3, Menu, X, Wallet, CreditCard, Eye, Database, Shield, PlusCircle, Zap, Sparkles, Search, Trophy, LineChart, Gift, Activity, Users, Scale, UserSearch, Rss } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { motion, AnimatePresence } from 'framer-motion';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useActivityNotifications } from '@/hooks/useActivityNotifications';

const navigation = [
  { name: 'Markets', href: '/', icon: Home },
  { name: 'Discover', href: '/discover', icon: Search },
  { name: 'Activity Feed', href: '/feed', icon: Rss },
  { name: 'Traders', href: '/traders', icon: UserSearch },
  { name: 'Portfolio Tracker', href: '/portfolio-tracker', icon: Activity },
  { name: 'Social', href: '/social', icon: Users },
  { name: 'Resolutions', href: '/resolutions', icon: Scale },
  { name: 'Leaderboard', href: '/leaderboard', icon: Trophy },
  { name: 'Analytics', href: '/analytics', icon: LineChart },
  { name: 'Referrals', href: '/referrals', icon: Gift },
  { name: 'Create Market', href: '/create-market', icon: PlusCircle },
  { name: 'All Markets', href: '/lmsr', icon: BarChart3 },
  { name: 'Data Marketplace', href: '/marketplace', icon: Database },
  { name: 'My Earnings', href: '/earnings', icon: TrendingUp },
  { name: 'Portfolio', href: '/portfolio', icon: Wallet },
  { name: 'Buy Tokens', href: '/buy-sui', icon: CreditCard },
  { name: 'Admin Panel', href: '/admin', icon: Shield },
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
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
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
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isMobile, isOpen]);

  return (
    <>
      {/* Hamburger Menu Button - Mobile Only */}
      {isMobile && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
        >
          <Button
            variant="ghost"
            size="icon"
            className="fixed top-4 left-4 z-50 lg:hidden glassmorphic hover:border-primary/30 backdrop-blur-xl"
            onClick={() => setIsOpen(!isOpen)}
          >
            <AnimatePresence mode="wait">
              {isOpen ? (
                <motion.div
                  key="close"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <X className="h-6 w-6" />
                </motion.div>
              ) : (
                <motion.div
                  key="menu"
                  initial={{ rotate: 90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: -90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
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
            transition={{ duration: 0.3 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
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
          type: "spring",
          stiffness: 300,
          damping: 30,
        }}
        className={cn(
          'fixed left-0 top-0 h-full w-64 glassmorphic-glow border-r border-border/50 z-40 backdrop-blur-xl',
          'lg:translate-x-0'
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo Header */}
          <motion.div
            className="p-6 border-b border-border/50"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
          >
            <div className="flex items-center gap-3">
              <motion.div
                animate={{
                  rotate: [0, 360],
                }}
                transition={{
                  duration: 20,
                  repeat: Infinity,
                  ease: "linear",
                }}
              >
                <Eye className="h-8 w-8 text-primary" />
              </motion.div>
              <div>
                <h2 className="text-xl font-bold gradient-text-animated">
                  Aletheia
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">Prediction Markets</p>
              </div>
            </div>
          </motion.div>

          {/* Navigation Links */}
          <nav className="flex-1 p-4 space-y-2">
            {navigation.map((item, index) => {
              const isActive = pathname === item.href;
              return (
                <motion.div
                  key={item.name}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 + 0.2, duration: 0.4 }}
                >
                  <Link
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group relative overflow-hidden',
                      isActive
                        ? 'bg-primary/10 text-primary border border-primary/20 shadow-lg shadow-primary/10'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground border border-transparent'
                    )}
                  >
                    {isActive && (
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-primary/10 via-accent/10 to-transparent"
                        layoutId="activeNav"
                        transition={{
                          type: "spring",
                          stiffness: 300,
                          damping: 30,
                        }}
                      />
                    )}
                    <motion.div
                      whileHover={{ scale: 1.1, rotate: 5 }}
                      whileTap={{ scale: 0.95 }}
                      className="relative z-10"
                    >
                      <item.icon className="h-5 w-5" />
                    </motion.div>
                    <span className="font-medium relative z-10">{item.name}</span>
                    {item.href === '/feed' && unreadCount > 0 && (
                      <Badge
                        variant="destructive"
                        className="ml-auto relative z-10 h-5 min-w-[20px] px-1 text-xs"
                      >
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </Badge>
                    )}
                    {isActive && !item.href.includes('/feed') && (
                      <motion.div
                        className="ml-auto w-1.5 h-1.5 rounded-full bg-primary"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 15,
                        }}
                      />
                    )}
                  </Link>
                </motion.div>
              );
            })}
          </nav>

          {/* Footer Info */}
          <motion.div
            className="p-4 border-t border-border/50 space-y-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            {/* Theme Toggle */}
            <div className="flex justify-center">
              <ThemeToggle />
            </div>

            <div className="text-xs text-muted-foreground text-center space-y-1">
              <p className="flex items-center justify-center gap-1">
                <span className="text-primary">●</span> Blockchain Powered
              </p>
              <p className="flex items-center justify-center gap-1">
                <span className="text-accent">●</span> Smart Pricing
              </p>
            </div>
          </motion.div>
        </div>
      </motion.aside>
    </>
  );
}


