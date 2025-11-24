import { SuiClient } from "@mysten/sui/client";

// Cache for resolved names
const nameCache = new Map<string, string | null>();
const pendingResolutions = new Map<string, Promise<string | null>>();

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
  network: "mainnet" | "testnet" | "devnet" = "testnet"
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
      // Use the built-in resolveNameServiceNames method (like Lumora does)
      const result = await (suiClient as any).resolveNameServiceNames({
        address: address,
      });

      // The result contains a data array with names
      const name = result?.data?.[0]; // Returns 'name.sui' or undefined

      if (name) {
        nameCache.set(address, name);
        return name;
      }

      // No name found - cache null to avoid repeated lookups
      nameCache.set(address, null);
      return null;
    } catch (error) {
      console.error("Error resolving SuiNS name:", error);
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
  fallbackFormat: (addr: string) => string = (addr) =>
    `${addr.slice(0, 6)}...${addr.slice(-4)}`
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
  network: "mainnet" | "testnet" | "devnet" = "testnet"
): Promise<void> {
  await Promise.all(
    addresses.map((address) => resolveSuiNSName(address, suiClient, network))
  );
}
