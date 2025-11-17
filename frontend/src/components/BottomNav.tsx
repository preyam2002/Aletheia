'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, BarChart3, TrendingUp, Wallet, Database, PlusCircle, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Markets', href: '/', icon: Home },
  { name: 'Game', href: '/price-game', icon: Zap },
  { name: 'Create', href: '/create-market', icon: PlusCircle },
  { name: 'Data', href: '/marketplace', icon: Database },
  { name: 'Portfolio', href: '/portfolio', icon: Wallet },
];

export function BottomNav() {
  const pathname = usePathname();

  // Don't show on landing page or graph page
  if (pathname === '/landing' || pathname.startsWith('/graph/')) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-xl border-t-2 border-cyan-400 shadow-[0_-5px_20px_rgba(0,255,255,0.3)] lg:hidden">
      <div className="flex justify-around items-center h-16">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'cyber-mono flex flex-col items-center justify-center flex-1 h-full gap-1 transition-all uppercase text-xs',
                isActive
                  ? 'text-cyan-400 bg-cyan-950/20 border-t-2 border-cyan-400'
                  : 'text-cyan-400/60 hover:text-cyan-400 hover:bg-cyan-950/10 active:bg-cyan-950/20'
              )}
            >
              <item.icon className={cn('h-5 w-5', isActive && 'stroke-[2.5px] drop-shadow-[0_0_5px_rgba(0,255,255,0.8)]')} />
              <span className="font-bold">{isActive && '> '}{item.name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
