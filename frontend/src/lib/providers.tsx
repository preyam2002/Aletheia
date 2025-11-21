'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SuiClientProvider, WalletProvider } from '@mysten/dapp-kit';
import { getFullnodeUrl } from '@mysten/sui/client';
import { useState } from 'react';
import '@mysten/dapp-kit/dist/index.css';
import { Toaster } from '@/components/ui/toaster';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AdminProvider } from '@/contexts/AdminContext';
import { TransactionErrorProvider } from '@/contexts/TransactionErrorContext';

const NETWORK = (process.env.NEXT_PUBLIC_SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';
const CUSTOM_RPC_URL = process.env.NEXT_PUBLIC_SUI_RPC_URL;

const networks = {
  testnet: { 
    url: CUSTOM_RPC_URL || getFullnodeUrl('testnet')
  },
  mainnet: { 
    url: CUSTOM_RPC_URL || getFullnodeUrl('mainnet')
  },
  devnet: { 
    url: CUSTOM_RPC_URL || getFullnodeUrl('devnet')
  },
};

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  }));

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <SuiClientProvider networks={networks} defaultNetwork={NETWORK}>
          <WalletProvider autoConnect>
            <AdminProvider>
              <TransactionErrorProvider>
                {children}
                <Toaster />
              </TransactionErrorProvider>
            </AdminProvider>
          </WalletProvider>
        </SuiClientProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
