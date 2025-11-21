'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, BarChart3, TrendingUp, Wallet, Database, PlusCircle, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'MARKETS', href: '/', icon: Home },
  { name: 'GAME', href: '/price-game', icon: Zap },
  { name: 'CREATE', href: '/create-market', icon: PlusCircle },
  { name: 'DATA', href: '/marketplace', icon: Database },
  { name: 'PORTFOLIO', href: '/portfolio', icon: Wallet },
];

export function BottomNav() {
  const pathname = usePathname();

  // Don't show on landing page or graph page
  if (pathname === '/landing' || pathname.startsWith('/graph/')) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background border-t-[3px] border-foreground/90 lg:hidden">
      <div className="flex justify-around items-center h-16">
        {navigation.map((item, index) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center flex-1 h-full gap-1 transition-all border-r-[2px] border-foreground/90 last:border-r-0',
                isActive
                  ? 'bg-foreground/90 text-background'
                  : 'bg-background text-foreground/90 hover:bg-foreground/90 hover:text-background'
              )}
            >
              <item.icon className={cn('h-4 w-4', isActive && 'stroke-[2px]')} />
              <span className="text-[10px] font-bold">{item.name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
