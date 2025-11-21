'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

interface MainContentProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  showTitle?: boolean;
  showBackButton?: boolean;
  backHref?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl' | '6xl' | '7xl' | 'full';
  className?: string;
}

const maxWidthClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '4xl': 'max-w-4xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
  full: 'max-w-full',
};

export function MainContent({
  children,
  title,
  subtitle,
  showTitle = true,
  showBackButton = false,
  backHref,
  maxWidth = '7xl',
  className,
}: MainContentProps) {
  const pathname = usePathname();
  const isLanding = pathname === '/landing';

  // Don't apply layout spacing on landing page
  if (isLanding) {
    return <>{children}</>;
  }

  return (
    <main
      className={cn(
        'min-h-screen',
        // Sidebar spacing on desktop
        'lg:ml-64',
        // Header spacing (header is h-14 sm:h-16 lg:h-20, so adjust accordingly)
        'pt-16 sm:pt-20 lg:pt-24',
        // Bottom nav spacing on mobile (h-16) + extra padding
        'pb-20 sm:pb-24 lg:pb-12',
        // Horizontal padding - reduced on mobile
        'px-3 py-4 sm:px-4 sm:py-6 md:px-8 md:py-8',
        className
      )}
    >
      <div className={cn('mx-auto', maxWidthClasses[maxWidth])}>
        {children}
      </div>
    </main>
  );
}

