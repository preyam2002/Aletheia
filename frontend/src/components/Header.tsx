'use client';

import { usePathname } from 'next/navigation';
import { WalletButton } from '@/components/WalletButton';

// Route to title mapping
const routeTitles: Record<string, { title: string; subtitle?: string }> = {
  '/': { title: 'Markets', subtitle: 'Explore prediction markets' },
  '/sealed-markets': { title: 'SEALED MARKETS', subtitle: 'Privacy-preserving prediction markets with SEAL on-chain encryption' },
  '/traders': { title: 'Traders', subtitle: 'Top traders and their performance' },
  '/discover': { title: 'Discover', subtitle: 'Find new markets' },
  '/feed': { title: 'Activity Feed', subtitle: 'Recent market activity' },
  '/portfolio': { title: 'My Portfolio', subtitle: 'Track your positions and performance' },
  '/social': { title: 'Social', subtitle: 'Connect with other traders' },
  '/resolutions': { title: 'Resolutions', subtitle: 'Market resolutions and outcomes' },
  '/leaderboard': { title: 'Leaderboard', subtitle: 'Top performers' },
  '/create-market': { title: 'Create Market', subtitle: 'Start a new prediction market' },
  '/earnings': { title: 'My Earnings', subtitle: 'View your earnings' },
  '/buy-sui': { title: 'Buy Tokens', subtitle: 'Purchase SUI tokens' },
  '/admin': { title: 'Admin Panel', subtitle: 'Administrative controls' },
  '/admin/dashboard': { title: 'Admin Dashboard', subtitle: 'System overview and controls' },
  '/admin/resolutions': { title: 'Admin Resolutions', subtitle: 'Manage market resolutions' },
  '/admin/oracles': { title: 'Admin Oracles', subtitle: 'Manage oracle accounts' },
  '/graph/[marketId]': { title: 'Market Analysis', subtitle: 'Detailed market insights and charts' },
  '/trader/[address]': { title: 'Trader Profile', subtitle: 'View trader statistics and activity' },
  '/profile/[address]': { title: 'Profile', subtitle: 'User profile and trading history' },
};

export function Header() {
  const pathname = usePathname();
  const showHeader = pathname !== '/landing';

  if (!showHeader) {
    return null;
  }

  // Get title from route mapping, handling dynamic routes
  let routeInfo = routeTitles[pathname];
  
  // Handle dynamic routes
  if (!routeInfo) {
    if (pathname.startsWith('/graph/')) {
      routeInfo = routeTitles['/graph/[marketId]'];
    } else if (pathname.startsWith('/trader/')) {
      routeInfo = routeTitles['/trader/[address]'];
    } else if (pathname.startsWith('/profile/')) {
      routeInfo = routeTitles['/profile/[address]'];
    }
  }
  
  const displayTitle = routeInfo?.title;
  const displaySubtitle = routeInfo?.subtitle;

  return (
    <header className="fixed top-0 left-0 right-0 lg:left-64 z-30 bg-background border-b-[3px] border-foreground/90">
      <div className="flex items-center justify-between px-4 md:px-6 h-16 lg:h-20">
        {/* Title */}
        {displayTitle && (
          <div className="flex-1 min-w-0">
            <h1 className="text-xl md:text-2xl lg:text-3xl font-bold text-foreground/90 truncate">
              {displayTitle}
            </h1>
            {displaySubtitle && (
              <p className="text-xs md:text-sm text-muted-foreground/90 font-semibold truncate">
                {displaySubtitle}
              </p>
            )}
          </div>
        )}

        {/* Wallet Button */}
        <div className="flex items-center flex-shrink-0">
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
