'use client';

import { ConnectButton, useCurrentAccount } from '@mysten/dapp-kit';
import { useBalance } from '@/hooks/useBalance';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import {
  Wallet,
  Copy,
  ExternalLink,
  User,
  LogOut,
  TrendingUp,
  History,
  Settings
} from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

export function WalletButton() {
  const account = useCurrentAccount();
  const { balance, balanceLoading } = useBalance();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const copyAddress = async () => {
    if (!account) return;

    try {
      await navigator.clipboard.writeText(account.address);
      setCopied(true);
      toast({
        title: "Address copied",
        description: "Wallet address copied to clipboard",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast({
        title: "Failed to copy",
        description: "Could not copy address to clipboard",
        variant: "destructive",
      });
    }
  };

  const openExplorer = () => {
    if (!account) return;
    window.open(`https://suiscan.xyz/testnet/account/${account.address}`, '_blank');
  };

  if (!account) {
    return <ConnectButton />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="flex items-center gap-2 md:gap-3 px-2 md:px-4 py-2 h-auto glassmorphic hover:bg-accent/50 transition-all"
        >
          <Wallet className="h-5 w-5 text-primary flex-shrink-0" />
          <div className="flex flex-col items-start min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs md:text-sm font-medium truncate">
                {balanceLoading ? '...' : `${balance} SUI`}
              </span>
            </div>
            <span className="text-[10px] md:text-xs text-muted-foreground truncate max-w-[80px] md:max-w-none">
              {account.address.slice(0, 4)}...{account.address.slice(-3)}
            </span>
          </div>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 glassmorphic">
        <DropdownMenuLabel>
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">Wallet</p>
            <p className="text-xs text-muted-foreground">
              {account.address.slice(0, 12)}...{account.address.slice(-12)}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <div className="px-2 py-2">
          <div className="flex items-center justify-between px-2 py-1.5 rounded-md bg-accent/20">
            <span className="text-sm text-muted-foreground">Balance</span>
            <span className="text-sm font-semibold text-primary">
              {balanceLoading ? 'Loading...' : `${balance} SUI`}
            </span>
          </div>
        </div>

        <DropdownMenuSeparator />

        <Link href="/portfolio">
          <DropdownMenuItem className="cursor-pointer">
            <TrendingUp className="mr-2 h-4 w-4" />
            <span>Portfolio</span>
          </DropdownMenuItem>
        </Link>

        <Link href="/portfolio-tracker">
          <DropdownMenuItem className="cursor-pointer">
            <History className="mr-2 h-4 w-4" />
            <span>Trading History</span>
          </DropdownMenuItem>
        </Link>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={copyAddress} className="cursor-pointer">
          <Copy className="mr-2 h-4 w-4" />
          <span>{copied ? 'Copied!' : 'Copy Address'}</span>
        </DropdownMenuItem>

        <DropdownMenuItem onClick={openExplorer} className="cursor-pointer">
          <ExternalLink className="mr-2 h-4 w-4" />
          <span>View on Explorer</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <div className="px-2 py-1">
          <ConnectButton />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
