'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { WalletButton } from '@/components/WalletButton';
import { cn } from '@/lib/utils';

const NETWORK = (process.env.NEXT_PUBLIC_SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';

export function Header() {
  const pathname = usePathname();
  const showHeader = pathname !== '/landing';

  if (!showHeader) {
    return null;
  }

  return (
    <header className="fixed top-0 left-0 right-0 lg:left-64 z-30 bg-background border-b-8 border-foreground">
      <div className="flex items-center justify-between px-4 md:px-6 h-16 lg:h-20">
        {/* Logo - links to home */}
        <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
          <Logo size="sm" showText={false} />
          <span className="brutalist-title text-xl lg:text-2xl hidden sm:block">
            ALETHEIA
          </span>
          {NETWORK !== 'mainnet' && (
            <span className="brutalist-mono text-[10px] uppercase px-2 py-1 border-2 border-foreground bg-yellow-400 text-foreground font-bold">
              {NETWORK}
            </span>
          )}
        </Link>

        {/* Wallet Button */}
        <div className="flex items-center">
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
