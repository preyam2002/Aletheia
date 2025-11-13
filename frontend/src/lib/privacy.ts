// Privacy utilities for SEAL encryption and Nautilus TEE integration

/**
 * Privacy modes for markets
 */
export enum PrivacyMode {
  PUBLIC = 'public', // Fully transparent
  ANONYMOUS = 'anonymous', // Hide trader identities
  PRIVATE = 'private', // Encrypted until resolution (requires SEAL)
  TEE_COMPUTE = 'tee_compute', // Use Nautilus TEE for private computation
}

/**
 * Privacy configuration for a market
 */
export interface PrivacyConfig {
  mode: PrivacyMode;
  sealEnabled: boolean; // Use SEAL for encryption
  nautilusEnabled: boolean; // Use Nautilus TEE for computation
  revealOnResolution: boolean; // Reveal data when market resolves
  anonymizeTraders: boolean; // Hide trader addresses
  encryptedFields: string[]; // Which fields to encrypt
}

/**
 * Default privacy configurations
 */
export const PRIVACY_PRESETS: Record<string, PrivacyConfig> = {
  public: {
    mode: PrivacyMode.PUBLIC,
    sealEnabled: false,
    nautilusEnabled: false,
    revealOnResolution: false,
    anonymizeTraders: false,
    encryptedFields: [],
  },
  anonymous: {
    mode: PrivacyMode.ANONYMOUS,
    sealEnabled: false,
    nautilusEnabled: false,
    revealOnResolution: false,
    anonymizeTraders: true,
    encryptedFields: [],
  },
  private: {
    mode: PrivacyMode.PRIVATE,
    sealEnabled: true,
    nautilusEnabled: false,
    revealOnResolution: true,
    anonymizeTraders: true,
    encryptedFields: ['statement', 'evidence', 'trades'],
  },
  tee: {
    mode: PrivacyMode.TEE_COMPUTE,
    sealEnabled: true,
    nautilusEnabled: true,
    revealOnResolution: true,
    anonymizeTraders: true,
    encryptedFields: ['statement', 'evidence', 'trades', 'positions'],
  },
};

/**
 * Check if a privacy mode requires SEAL encryption
 */
export function requiresSEAL(config: PrivacyConfig): boolean {
  return config.sealEnabled && config.encryptedFields.length > 0;
}

/**
 * Check if a privacy mode requires Nautilus TEE
 */
export function requiresNautilus(config: PrivacyConfig): boolean {
  return config.nautilusEnabled;
}

/**
 * Anonymize an address for display
 */
export function anonymizeAddress(address: string, showPrefix: boolean = false): string {
  if (showPrefix) {
    return `${address.slice(0, 6)}...****`;
  }
  return 'Anonymous';
}

/**
 * Get privacy badge label
 */
export function getPrivacyBadge(mode: PrivacyMode): {
  label: string;
  color: string;
  description: string;
} {
  switch (mode) {
    case PrivacyMode.PUBLIC:
      return {
        label: 'Public',
        color: 'bg-gray-500/20 text-gray-400',
        description: 'All data is publicly visible',
      };
    case PrivacyMode.ANONYMOUS:
      return {
        label: 'Anonymous',
        color: 'bg-blue-500/20 text-blue-400',
        description: 'Trader identities are hidden',
      };
    case PrivacyMode.PRIVATE:
      return {
        label: 'Private (SEAL)',
        color: 'bg-purple-500/20 text-purple-400',
        description: 'Encrypted with SEAL until resolution',
      };
    case PrivacyMode.TEE_COMPUTE:
      return {
        label: 'TEE Private (Nautilus)',
        color: 'bg-indigo-500/20 text-indigo-400',
        description: 'Encrypted computation in Trusted Execution Environment',
      };
  }
}

/**
 * Privacy features for market analytics
 */
export interface PrivacyAnalytics {
  totalVolume: number; // Aggregated volume (public)
  traderCount: number; // Number of traders (public)
  averagePosition: number; // Average position size (aggregated)
  // Individual positions are hidden in private modes
}

/**
 * Compute privacy-preserving analytics
 * This simulates TEE computation - in production, would use Nautilus
 */
export function computePrivateAnalytics(
  positions: Array<{ trader: string; amount: number }>,
  privacyMode: PrivacyMode
): PrivacyAnalytics {
  // Aggregated data only - no individual positions revealed
  const totalVolume = positions.reduce((sum, p) => sum + p.amount, 0);
  const traderCount = new Set(positions.map((p) => p.trader)).size;
  const averagePosition = traderCount > 0 ? totalVolume / traderCount : 0;

  return {
    totalVolume,
    traderCount,
    averagePosition,
  };
}

/**
 * Check if user can view market details based on privacy config
 */
export function canViewMarketDetails(
  config: PrivacyConfig,
  isResolved: boolean,
  isCreator: boolean = false
): boolean {
  // Creator can always see their market
  if (isCreator) return true;

  // Public markets are always visible
  if (config.mode === PrivacyMode.PUBLIC) return true;

  // Private markets reveal on resolution
  if (config.mode === PrivacyMode.PRIVATE || config.mode === PrivacyMode.TEE_COMPUTE) {
    return isResolved && config.revealOnResolution;
  }

  // Anonymous markets are visible but traders are hidden
  return true;
}

/**
 * Format trader display based on privacy settings
 */
export function formatTrader(
  address: string,
  config: PrivacyConfig,
  currentUserAddress?: string
): string {
  // Always show current user's own address
  if (currentUserAddress && address === currentUserAddress) {
    return `You (${address.slice(0, 6)}...${address.slice(-4)})`;
  }

  // Anonymize if configured
  if (config.anonymizeTraders) {
    return anonymizeAddress(address);
  }

  // Default: show abbreviated address
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
