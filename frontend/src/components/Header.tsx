'use client';

import { WalletButton } from '@/components/WalletButton';

export function Header() {
  return (
    <header className="fixed top-0 right-0 z-50 p-4 lg:p-6">
      <WalletButton />
    </header>
  );
}
