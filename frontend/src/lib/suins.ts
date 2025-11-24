import { SuiClient } from '@mysten/sui/client';
import { SuinsClient } from '@mysten/suins';

// Cache for resolved names
const nameCache = new Map<string, string | null>();
const pendingResolutions = new Map<string, Promise<string | null>>();
const suinsClients = new Map<string, SuinsClient>();

/**
 * Get or create a SuinsClient instance for the given network
 */
function getSuinsClient(
  suiClient: SuiClient,
  network: 'mainnet' | 'testnet' | 'devnet' = 'testnet'
): SuinsClient {
  const key = network;
  if (!suinsClients.has(key)) {
    suinsClients.set(
      key,
      new SuinsClient({
        client: suiClient as any,
        network: network === 'devnet' ? 'testnet' : network, // devnet uses testnet registry
      })
    );
  }
  return suinsClients.get(key)!;
}

/**
 * Resolve a SuiNS name from an address using the official SDK
 * @param address The Sui address to resolve
 * @param suiClient The Sui client instance
 * @param network The network (mainnet, testnet, devnet)
 * @returns The SuiNS name if found, null otherwise
 */
export async function resolveSuiNSName(
  address: string,
  suiClient: SuiClient,
  network: 'mainnet' | 'testnet' | 'devnet' = 'testnet'
): Promise<string | null> {
  // Check cache first
  if (nameCache.has(address)) {
    return nameCache.get(address) || null;
  }

  // Check if already resolving
  if (pendingResolutions.has(address)) {
    return pendingResolutions.get(address)!;
  }

  // Start resolution
  const resolutionPromise = (async () => {
    try {
      // Note: SuinsClient doesn't support reverse lookup (address -> name)
      // The getNameRecord method only supports forward lookup (name -> address)
      // For reverse lookup, we would need to query the blockchain directly
      // or use an external service. For now, we'll return null.
      // TODO: Implement reverse lookup by querying SuiNS registry directly
      
      // Cache null to avoid repeated lookups
      nameCache.set(address, null);
      return null;
    } catch (error) {
      console.error('Error resolving SuiNS name:', error);
      nameCache.set(address, null);
      return null;
    } finally {
      pendingResolutions.delete(address);
    }
  })();

  pendingResolutions.set(address, resolutionPromise);
  return resolutionPromise;
}

/**
 * Format an address with SuiNS name if available
 * @param address The Sui address
 * @param suiNSName The SuiNS name (if resolved)
 * @param fallbackFormat Function to format address if no name is available
 * @returns Formatted display string
 */
export function formatAddressWithSuiNS(
  address: string,
  suiNSName: string | null | undefined,
  fallbackFormat: (addr: string) => string = (addr) => `${addr.slice(0, 6)}...${addr.slice(-4)}`
): string {
  if (suiNSName) {
    return suiNSName;
  }
  return fallbackFormat(address);
}

/**
 * Clear the SuiNS name cache
 */
export function clearSuiNSCache() {
  nameCache.clear();
  pendingResolutions.clear();
}

/**
 * Preload SuiNS names for multiple addresses
 */
export async function preloadSuiNSNames(
  addresses: string[],
  suiClient: SuiClient,
  network: 'mainnet' | 'testnet' | 'devnet' = 'testnet'
): Promise<void> {
  await Promise.all(
    addresses.map((address) => resolveSuiNSName(address, suiClient, network))
  );
}

