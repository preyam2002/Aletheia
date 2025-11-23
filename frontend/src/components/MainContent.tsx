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
        'ml-20 lg:ml-64',
        'pt-16 sm:pt-[4.5rem] lg:pt-[5.5rem]',
        'pb-20 sm:pb-8 lg:pb-8',
        'px-3 sm:px-4 md:px-8',
        className
      )}
    >
      <div className={cn('mx-auto', maxWidthClasses[maxWidth])}>
        {children}
      </div>
    </main>
  );
}

