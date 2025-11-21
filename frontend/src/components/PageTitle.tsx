'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PageTitleProps {
  title?: string;
  subtitle?: string;
  showBackButton?: boolean;
  backHref?: string;
  className?: string;
}

// Route to title mapping
const routeTitles: Record<string, { title: string; subtitle?: string }> = {
  '/': { title: 'Markets', subtitle: 'Explore prediction markets' },
  '/sealed-markets': { title: 'SEALED MARKETS', subtitle: 'Privacy-preserving prediction markets with SEAL on-chain encryption' },
  '/traders': { title: 'Traders', subtitle: 'Top traders and their performance' },
  '/discover': { title: 'Discover', subtitle: 'Find new markets' },
  '/feed': { title: 'Activity Feed', subtitle: 'Recent market activity' },
  '/portfolio': { title: 'My Portfolio', subtitle: 'Track your positions and performance' },
  '/portfolio-tracker': { title: 'Portfolio Tracker', subtitle: 'Monitor your investments' },
  '/social': { title: 'Social', subtitle: 'Connect with other traders' },
  '/resolutions': { title: 'Resolutions', subtitle: 'Market resolutions and outcomes' },
  '/leaderboard': { title: 'Leaderboard', subtitle: 'Top performers' },
  '/analytics': { title: 'Analytics', subtitle: 'Market insights and statistics' },
  '/referrals': { title: 'Referrals', subtitle: 'Invite friends and earn rewards' },
  '/create-market': { title: 'Create Market', subtitle: 'Start a new prediction market' },
  '/price-game': { title: 'Price Game', subtitle: 'Predict and win' },
  '/yield': { title: 'Yield Vault', subtitle: 'Earn yield on your SUI' },
  '/markets': { title: 'All Markets', subtitle: 'Browse all prediction markets' },
  '/marketplace': { title: 'Data Marketplace', subtitle: 'Buy and sell market data' },
  '/earnings': { title: 'My Earnings', subtitle: 'View your earnings' },
  '/buy-sui': { title: 'Buy Tokens', subtitle: 'Purchase SUI tokens' },
  '/admin': { title: 'Admin Panel', subtitle: 'Administrative controls' },
  '/admin/dashboard': { title: 'Admin Dashboard', subtitle: 'System overview and controls' },
  '/admin/resolutions': { title: 'Admin Resolutions', subtitle: 'Manage market resolutions' },
  '/admin/oracles': { title: 'Admin Oracles', subtitle: 'Manage oracle accounts' },
  '/rewards': { title: 'Rewards', subtitle: 'Claim your trading rewards' },
  '/ai-suggestions': { title: 'AI Market Suggestions', subtitle: 'Discover AI-powered market ideas' },
  '/graph/[marketId]': { title: 'Market Analysis', subtitle: 'Detailed market insights and charts' },
  '/trader/[address]': { title: 'Trader Profile', subtitle: 'View trader statistics and activity' },
  '/profile/[address]': { title: 'Profile', subtitle: 'User profile and trading history' },
};

export function PageTitle({ 
  title, 
  subtitle, 
  showBackButton = false,
  backHref,
  className 
}: PageTitleProps) {
  const pathname = usePathname();
  
  // Don't show on landing page
  if (pathname === '/landing') {
    return null;
  }

  // Get title from props or route mapping
  const routeInfo = routeTitles[pathname] || {};
  const displayTitle = title || routeInfo.title;
  const displaySubtitle = subtitle || routeInfo.subtitle;

  // If no title found, don't render
  if (!displayTitle) {
    return null;
  }

  return (
    <div className={cn('mb-6 lg:mb-8', className)}>
      {showBackButton && (
        <div className="mb-4">
          <Button
            variant="ghost"
            size="sm"
            asChild={!!backHref}
            onClick={backHref ? undefined : () => window.history.back()}
          >
            {backHref ? (
              <Link href={backHref}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Link>
            ) : (
              <>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </>
            )}
          </Button>
        </div>
      )}
      
      <div className="border-b-[3px] border-foreground/90 pb-4">
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-2 text-foreground/90">
          {displayTitle}
        </h1>
        {displaySubtitle && (
          <p className="text-base md:text-lg text-muted-foreground/90 font-semibold">
            {displaySubtitle}
          </p>
        )}
      </div>
    </div>
  );
}

