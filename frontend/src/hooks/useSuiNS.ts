import { useState, useEffect } from 'react';
import { useSuiClient } from '@mysten/dapp-kit';
import { resolveSuiNSName, formatAddressWithSuiNS } from '@/lib/suins';
import { NETWORK } from '@/lib/suiClient';

/**
 * Hook to resolve and format an address with SuiNS name
 */
export function useSuiNS(address: string | null | undefined) {
  const suiClient = useSuiClient();
  const [suiNSName, setSuiNSName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!address) {
      setSuiNSName(null);
      return;
    }

    let cancelled = false;

    const resolveName = async () => {
      setLoading(true);
      try {
        const name = await resolveSuiNSName(address, suiClient as any, NETWORK);
        if (!cancelled) {
          setSuiNSName(name);
        }
      } catch (error) {
        console.error('Error resolving SuiNS name:', error);
        if (!cancelled) {
          setSuiNSName(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    resolveName();

    return () => {
      cancelled = true;
    };
  }, [address, suiClient]);

  const formatAddress = (fallbackFormat?: (addr: string) => string) => {
    if (!address) return '';
    return formatAddressWithSuiNS(address, suiNSName, fallbackFormat);
  };

  return {
    suiNSName,
    loading,
    formatAddress,
    displayName: formatAddress(),
  };
}

/**
 * Hook to resolve multiple SuiNS names at once
 */
export function useSuiNSBatch(addresses: string[]) {
  const suiClient = useSuiClient();
  const [names, setNames] = useState<Map<string, string | null>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (addresses.length === 0) {
      setNames(new Map());
      return;
    }

    let cancelled = false;

    const resolveNames = async () => {
      setLoading(true);
      try {
        const nameMap = new Map<string, string | null>();
        await Promise.all(
          addresses.map(async (address) => {
            const name = await resolveSuiNSName(address, suiClient as any, NETWORK);
            if (!cancelled) {
              nameMap.set(address, name);
            }
          })
        );
        if (!cancelled) {
          setNames(nameMap);
        }
      } catch (error) {
        console.error('Error resolving SuiNS names:', error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    resolveNames();

    return () => {
      cancelled = true;
    };
  }, [addresses.join(','), suiClient]);

  const getName = (address: string) => names.get(address) || null;
  const formatAddress = (address: string, fallbackFormat?: (addr: string) => string) => {
    const name = getName(address);
    return formatAddressWithSuiNS(address, name, fallbackFormat);
  };

  return {
    names,
    loading,
    getName,
    formatAddress,
  };
}



