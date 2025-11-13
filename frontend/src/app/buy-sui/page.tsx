'use client';

import { WalletButton } from '@/components/WalletButton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ExternalLink, CreditCard, Wallet, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const exchanges = [
  {
    name: 'Coinbase',
    description: 'Most popular exchange for beginners',
    url: 'https://www.coinbase.com',
    features: ['Easy verification', 'Fiat on-ramp', 'Mobile app'],
  },
  {
    name: 'Kraken',
    description: 'Advanced features and lower fees',
    url: 'https://www.kraken.com',
    features: ['Lower fees', 'Advanced trading', 'Staking'],
  },
  {
    name: 'Binance',
    description: 'Global exchange with high liquidity',
    url: 'https://www.binance.com',
    features: ['High liquidity', 'Many coins', 'P2P trading'],
  },
  {
    name: 'OKX',
    description: 'Direct Sui support',
    url: 'https://www.okx.com',
    features: ['Sui native', 'Web3 wallet', 'DeFi integration'],
  },
];

export default function BuySuiPage() {
  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="text-4xl md:text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
              How to Buy SUI
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground">
              Get started with Aletheia in 3 easy steps
            </p>
          </div>
          <WalletButton />
        </div>

        {/* Quick Steps */}
        <div className="grid gap-6 mb-8">
          <Card className="glassmorphic">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-500/20 text-blue-400 font-bold">
                  1
                </div>
                <div>
                  <CardTitle>Create an Exchange Account</CardTitle>
                  <CardDescription>
                    Sign up on a crypto exchange that supports SUI
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Choose an exchange from the list below. You&apos;ll need to complete KYC
                verification (identity verification) which typically takes a few minutes
                to a few hours.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-purple-500/20 text-purple-400 font-bold">
                  2
                </div>
                <div>
                  <CardTitle>Buy SUI with Fiat</CardTitle>
                  <CardDescription>
                    Use your credit card or bank transfer
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Once verified, you can buy SUI directly with USD, EUR, or other fiat
                currencies. Most exchanges accept credit cards, debit cards, and bank
                transfers.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-green-500/20 text-green-400 font-bold">
                  3
                </div>
                <div>
                  <CardTitle>Connect Your Sui Wallet</CardTitle>
                  <CardDescription>
                    Transfer SUI to your personal wallet
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Install a Sui wallet extension (Sui Wallet, Suiet, or Martian), then
                withdraw your SUI from the exchange to your wallet address. Click the
                button above to connect your wallet to Aletheia.
              </p>
              <div className="flex gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    window.open('https://chrome.google.com/webstore/detail/sui-wallet', '_blank')
                  }
                >
                  <ExternalLink className="w-4 h-4 mr-2" />
                  Sui Wallet
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    window.open('https://chrome.google.com/webstore/detail/suiet', '_blank')
                  }
                >
                  <ExternalLink className="w-4 h-4 mr-2" />
                  Suiet
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Exchanges */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold mb-4">Recommended Exchanges</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {exchanges.map((exchange) => (
              <Card key={exchange.name} className="glassmorphic">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    {exchange.name}
                    <ExternalLink className="w-5 h-5 text-muted-foreground" />
                  </CardTitle>
                  <CardDescription>{exchange.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 mb-4">
                    {exchange.features.map((feature) => (
                      <li key={feature} className="text-sm text-muted-foreground flex items-center">
                        <ArrowRight className="w-4 h-4 mr-2 text-blue-400" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    onClick={() => window.open(exchange.url, '_blank')}
                  >
                    Visit {exchange.name}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Important Notes */}
        <Card className="glassmorphic border-yellow-500/20 bg-yellow-500/5">
          <CardHeader>
            <CardTitle className="text-yellow-500">Important Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              • <strong>Security:</strong> Always enable 2FA (two-factor authentication) on
              your exchange account.
            </p>
            <p>
              • <strong>Withdrawal Fees:</strong> Exchanges charge a small fee to withdraw
              SUI to your wallet (usually 0.1-1 SUI).
            </p>
            <p>
              • <strong>Testnet vs Mainnet:</strong> Aletheia may be running on Sui Testnet.
              Testnet SUI has no real value and can be obtained for free from faucets.
            </p>
            <p>
              • <strong>Never share your seed phrase:</strong> Your wallet seed phrase gives
              full access to your funds. Never share it with anyone.
            </p>
          </CardContent>
        </Card>

        {/* CTA */}
        <div className="mt-8 text-center">
          <Link href="/lmsr">
            <Button size="lg" className="min-h-12">
              <Wallet className="w-5 h-5 mr-2" />
              Start Trading Markets
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
