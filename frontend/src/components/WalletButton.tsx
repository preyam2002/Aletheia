'use client';

import { ConnectButton, useCurrentAccount } from '@mysten/dapp-kit';

export function WalletButton() {
  const account = useCurrentAccount();

  return (
    <div className="flex items-center gap-4">
      {account && (
        <div className="cyber-mono text-sm text-cyan-400 neon-border px-3 py-1.5 bg-black/80">
          <span className="text-cyan-400/60">&gt; </span>
          {account.address.slice(0, 6)}...{account.address.slice(-4)}
        </div>
      )}
      <ConnectButton />
    </div>
  );
}
