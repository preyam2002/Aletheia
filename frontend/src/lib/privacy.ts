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
 * Format trader display based on privacy settings
 * @param address The trader address
 * @param config Privacy configuration
 * @param currentUserAddress Optional current user's address
 * @param suiNSName Optional SuiNS name for the address
 */
export function formatTrader(
  address: string,
  config: PrivacyConfig,
  currentUserAddress?: string,
  suiNSName?: string | null
): string {
  // Always show current user's own address
  if (currentUserAddress && address === currentUserAddress) {
    const displayAddress = suiNSName || `${address.slice(0, 6)}...${address.slice(-4)}`;
    return `You (${displayAddress})`;
  }

  // Anonymize if configured
  if (config.anonymizeTraders) {
    return anonymizeAddress(address);
  }

  // Use SuiNS name if available, otherwise show abbreviated address
  if (suiNSName) {
    return suiNSName;
  }

  // Default: show abbreviated address
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
