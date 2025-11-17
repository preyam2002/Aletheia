'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, BarChart3, TrendingUp, Wallet, Database, PlusCircle, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Markets', href: '/', icon: Home },
  { name: 'Create', href: '/create-market', icon: PlusCircle },
  { name: 'Data', href: '/marketplace', icon: Database },
  { name: 'Portfolio', href: '/portfolio', icon: Wallet },
  { name: 'Earnings', href: '/earnings', icon: TrendingUp },
];

export function BottomNav() {
  const pathname = usePathname();

  // Don't show on landing page or graph page
  if (pathname === '/landing' || pathname.startsWith('/graph/')) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-xl border-t border-gray-800 lg:hidden">
      <div className="flex justify-around items-center h-16">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors',
                isActive
                  ? 'text-white bg-gray-800/50'
                  : 'text-gray-400 hover:text-white active:bg-gray-800/30'
              )}
            >
              <item.icon className={cn('h-5 w-5', isActive && 'stroke-[2.5px]')} />
              <span className="text-xs font-medium">{item.name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
