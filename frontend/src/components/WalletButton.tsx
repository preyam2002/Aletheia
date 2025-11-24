"use client";

import { useState } from "react";
import {
  useAccounts,
  useConnectWallet,
  useCurrentAccount,
  useDisconnectWallet,
  useSwitchAccount,
  useWallets,
} from "@mysten/dapp-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Wallet,
  ChevronDown,
  LogOut,
  Check,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBalance } from "@/hooks/useBalance";
import { useSuiNS } from "@/hooks/useSuiNS";

export function WalletButton() {
  const accounts = useAccounts();
  const currentAccount = useCurrentAccount();
  const wallets = useWallets();
  const { mutate: connect } = useConnectWallet();
  const { mutate: disconnect } = useDisconnectWallet();
  const { mutate: switchAccount } = useSwitchAccount();
  const { balance, balanceLoading, refreshBalance } = useBalance();
  const { formatAddress: formatAddressWithSuiNS } = useSuiNS(
    currentAccount?.address
  );

  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  // Format address: first 4 and last 4 characters (fallback)
  const formatAddress = (address: string) => {
    if (address.length <= 8) return address;
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  // If no account connected, show connect button
  if (!currentAccount) {
    return (
      <>
        <Button
          onClick={() => setShowWalletModal(true)}
          variant="outline"
          size="sm"
          className="gap-1 sm:gap-2"
        >
          <Wallet className="h-4 w-4" />
          <Badge
            variant="outline"
            className="text-[10px] px-1.5 py-0 h-4 border-foreground/60"
          >
            TESTNET
          </Badge>
          <span className="hidden xs:inline">CONNECT</span>
          <span className="hidden sm:inline">WALLET</span>
        </Button>

        {/* Wallet Selection Modal */}
        {showWalletModal && (
          <div
            className="fixed inset-0 bg-background/90 z-50 flex items-center justify-center p-4"
            onClick={() => setShowWalletModal(false)}
          >
            <Card
              className="w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <CardHeader>
                <CardTitle>CONNECT WALLET</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {wallets.map((wallet) => (
                  <Button
                    key={wallet.name}
                    onClick={() => {
                      connect(
                        { wallet },
                        {
                          onSuccess: () => setShowWalletModal(false),
                        }
                      );
                    }}
                    variant="outline"
                    className="w-full justify-start gap-3 h-auto py-4"
                  >
                    {wallet.icon && (
                      <img
                        src={wallet.icon}
                        alt={wallet.name}
                        className="h-6 w-6"
                      />
                    )}
                    <span>{wallet.name}</span>
                  </Button>
                ))}
                {wallets.length === 0 && (
                  <div className="space-y-4 py-6">
                    <p className="brutalist-mono text-xs uppercase text-center opacity-60 mb-4">
                      NO WALLETS DETECTED
                    </p>
                    <div className="space-y-3 border-2 border-foreground/20 bg-background/40 p-4">
                      <p className="brutalist-mono text-xs uppercase font-bold text-center mb-3">
                        GET STARTED:
                      </p>
                      <div className="space-y-2">
                        <a
                          href="https://chrome.google.com/webstore/detail/sui-wallet/opcgpfmipidbgpenhmajoajpbobppdil"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 w-full px-3 py-2 border-2 border-primary/30 bg-primary/5 hover:border-primary/50 hover:bg-primary/10 transition-all brutalist-mono text-xs uppercase"
                        >
                          <span>Download Sui Wallet</span>
                          <ExternalLink className="h-3 w-3 flex-shrink-0" />
                        </a>
                        <a
                          href="https://faucet.sui.io/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 w-full px-3 py-2 border-2 border-success/30 bg-success/5 hover:border-success/50 hover:bg-success/10 transition-all brutalist-mono text-xs uppercase"
                        >
                          <span>Get Testnet SUI</span>
                          <ExternalLink className="h-3 w-3 flex-shrink-0" />
                        </a>
                      </div>
                      <p className="brutalist-mono text-[10px] uppercase text-center opacity-50 mt-3">
                        After installing, refresh this page
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </>
    );
  }

  // If account connected, show account info with menu
  return (
    <div className="relative">
      <Button
        onClick={() => setShowAccountMenu(!showAccountMenu)}
        variant="outline"
        size="sm"
        className="gap-1 sm:gap-2 min-w-0 border-2 border-chart-1/50 hover:border-chart-1 hover:bg-chart-1/10"
      >
        <Wallet className="h-4 w-4 flex-shrink-0" />
        <Badge
          variant="outline"
          className="text-[10px] px-1.5 py-0 h-4 border-foreground/60"
        >
          TESTNET
        </Badge>
        <span className="brutalist-mono text-xs truncate">
          {currentAccount.address
            ? formatAddressWithSuiNS((addr) => formatAddress(addr))
            : ""}
        </span>
        <ChevronDown className="h-3 w-3 flex-shrink-0" />
      </Button>

      {/* Account Menu Dropdown */}
      {showAccountMenu && (
        <>
          {/* Backdrop to close menu */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowAccountMenu(false)}
          />

          {/* Menu */}
          <Card className="absolute right-0 top-full mt-2 w-64 sm:w-72 max-w-[calc(100vw-2rem)] z-50">
            <CardContent className="p-0">
              {/* Current Account */}
              <div className="border-b-4 border-chart-1 p-4">
                <p className="brutalist-mono text-xs uppercase opacity-60 mb-2">
                  CONNECTED ACCOUNT
                </p>
                <p className="brutalist-mono text-xs font-bold break-all mb-2">
                  {currentAccount.address}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <p className="brutalist-mono text-xs opacity-60">
                    Balance: {balanceLoading ? "..." : `${balance} SUI`}
                  </p>
                  <button
                    onClick={refreshBalance}
                    disabled={balanceLoading}
                    className="p-1 hover:bg-foreground hover:text-background transition-all disabled:opacity-50"
                    title="Refresh balance"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${
                        balanceLoading ? "animate-spin" : ""
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Other Accounts (if any) */}
              {accounts.length > 1 && (
                <div className="border-b-4 border-foreground">
                  <p className="brutalist-mono text-xs uppercase opacity-60 p-4 pb-2">
                    SWITCH ACCOUNT
                  </p>
                  {accounts.map((account) => (
                    <button
                      key={account.address}
                      onClick={() => {
                        switchAccount(
                          { account },
                          {
                            onSuccess: () => {
                              setShowAccountMenu(false);
                            },
                            onError: (error) => {
                              console.error("Failed to switch account:", error);
                            },
                          }
                        );
                      }}
                      className={cn(
                        "w-full text-left px-4 py-3 brutalist-mono text-xs transition-all hover:bg-foreground hover:text-background flex items-center justify-between gap-2",
                        currentAccount &&
                          account.address === currentAccount.address &&
                          "bg-foreground text-background"
                      )}
                    >
                      <span className="truncate">
                        {formatAddress(account.address)}
                      </span>
                      {currentAccount &&
                        account.address === currentAccount.address && (
                          <Check className="h-3 w-3 flex-shrink-0" />
                        )}
                    </button>
                  ))}
                </div>
              )}

              {/* Disconnect Button */}
              <button
                onClick={() => {
                  disconnect();
                  setShowAccountMenu(false);
                }}
                className="w-full px-4 py-3 brutalist-mono text-xs font-bold uppercase transition-all hover:bg-foreground hover:text-background flex items-center gap-2"
              >
                <LogOut className="h-4 w-4" />
                DISCONNECT
              </button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
