'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, TrendingUp, BarChart3, Menu, X, Wallet, CreditCard, Eye, Database, Shield, PlusCircle, Zap, Sparkles, Search, Trophy, LineChart, Gift, Activity, Users, Scale } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { ThemeToggle } from '@/components/ThemeToggle';

const navigation = [
  { name: 'Markets', href: '/', icon: Home },
  { name: 'Discover', href: '/discover', icon: Search },
  { name: 'Portfolio Tracker', href: '/portfolio-tracker', icon: Activity },
  { name: 'Social', href: '/social', icon: Users },
  { name: 'Resolutions', href: '/resolutions', icon: Scale },
  { name: 'Leaderboard', href: '/leaderboard', icon: Trophy },
  { name: 'Analytics', href: '/analytics', icon: LineChart },
  { name: 'Rewards', href: '/rewards', icon: Gift },
  { name: 'Referrals', href: '/referrals', icon: Gift },
  { name: 'Create Market', href: '/create-market', icon: PlusCircle },
  { name: 'Price Game', href: '/price-game', icon: Zap },
  { name: 'Yield Vault', href: '/yield', icon: Sparkles },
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
            className="fixed top-4 left-4 z-50 lg:hidden neon-border bg-black/90 hover:bg-cyan-400 hover:text-black backdrop-blur-xl"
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
          'fixed left-0 top-0 h-full w-64 bg-black/90 border-r-2 border-cyan-400 z-40 backdrop-blur-xl',
          'lg:translate-x-0 shadow-[0_0_20px_rgba(0,255,255,0.3)]'
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo Header - Terminal Style */}
          <motion.div
            className="p-6 border-b-2 border-cyan-400"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
          >
            <div className="cyber-mono text-xs text-cyan-400/60 mb-2">
              $ ssh user@aletheia.sui
            </div>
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
                <Eye className="h-8 w-8 text-cyan-400 drop-shadow-[0_0_10px_rgba(0,255,255,0.8)]" />
              </motion.div>
              <div>
                <h2 className="cyber-title text-xl text-cyan-400 neon-text">
                  ALETHEIA
                </h2>
                <p className="cyber-mono text-xs text-pink-400 mt-0.5 terminal-cursor">_MARKETS</p>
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
                      'cyber-mono flex items-center gap-3 px-4 py-3 transition-all duration-300 group relative overflow-hidden text-xs uppercase',
                      isActive
                        ? 'bg-cyan-950/20 text-cyan-400 border-2 border-cyan-400 shadow-[0_0_5px_#00ffff,inset_0_0_5px_#00ffff]'
                        : 'text-cyan-400/60 hover:bg-cyan-950/10 hover:text-cyan-400 border-2 border-transparent'
                    )}
                  >
                    {isActive && (
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-cyan-400/10 via-pink-400/10 to-transparent"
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
                      <item.icon className="h-4 w-4" />
                    </motion.div>
                    <span className="font-bold relative z-10">&gt; {item.name}</span>
                    {isActive && (
                      <motion.div
                        className="ml-auto text-cyan-400 terminal-cursor"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 15,
                        }}
                      >
                        _
                      </motion.div>
                    )}
                  </Link>
                </motion.div>
              );
            })}
          </nav>

          {/* Footer Info - Terminal Style */}
          <motion.div
            className="p-4 border-t-2 border-cyan-400 space-y-3 bg-black/50"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <div className="cyber-mono text-xs text-cyan-400/60 text-center space-y-1">
              <p className="flex items-center justify-center gap-2">
                <span className="text-green-400 terminal-cursor">●</span>
                <span className="text-green-400">ONLINE</span>
              </p>
              <p className="flex items-center justify-center gap-2">
                <span className="text-cyan-400">●</span>
                <span>BLOCKCHAIN_POWERED</span>
              </p>
              <p className="flex items-center justify-center gap-2">
                <span className="text-pink-400">●</span>
                <span>SMART_PRICING</span>
              </p>
            </div>
          </motion.div>
        </div>
      </motion.aside>
    </>
  );
}


