'use client';

import { ConnectButton, useCurrentAccount } from '@mysten/dapp-kit';

export function WalletButton() {
  const account = useCurrentAccount();

  return (
    <div className="flex items-center gap-4">
      {account && (
        <div className="brutalist-mono text-xs font-bold uppercase border-4 border-foreground px-4 py-2 bg-background">
          {account.address.slice(0, 6)}...{account.address.slice(-4)}
        </div>
      )}
      <div className="brutalist-wallet-connect">
        <ConnectButton />
      </div>
    </div>
  );
}
