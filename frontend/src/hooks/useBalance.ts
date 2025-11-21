import { useState, useEffect, useCallback } from 'react';
import { useCurrentAccount, useSuiClient } from '@mysten/dapp-kit';

export function useBalance() {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const [balance, setBalance] = useState<string>('0');
  const [balanceLoading, setBalanceLoading] = useState(false);

  const fetchBalance = useCallback(async () => {
    if (!account) {
      setBalance('0');
      return;
    }

    setBalanceLoading(true);
    try {
      const balanceData = await suiClient.getBalance({
        owner: account.address,
      });

      // Convert MIST to SUI (1 SUI = 1_000_000_000 MIST)
      const suiBalance = Number(balanceData.totalBalance) / 1_000_000_000;
      setBalance(suiBalance.toFixed(4));
    } catch (error) {
      console.error('Error fetching balance:', error);
      setBalance('0');
    } finally {
      setBalanceLoading(false);
    }
  }, [account?.address, suiClient]);

  useEffect(() => {
    fetchBalance();
    // Only fetch on mount and when account changes, no auto-refresh interval
  }, [fetchBalance]);

  return { balance, balanceLoading, refreshBalance: fetchBalance };
}
