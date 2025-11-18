/**
 * TypeScript type definitions for SEAL (Sui Encrypted Archive Layer)
 * Used for privacy-preserving encrypted trading in sealed markets
 */

import { SuiClient } from '@mysten/sui/client';

// ============================================================================
// SEAL Core Types
// ============================================================================

/**
 * SEAL encrypted object structure
 * Contains encrypted data that can only be decrypted with proper keys
 */
export interface SealEncryptedObject {
  /** Encrypted ciphertext bytes (AES-256-GCM) */
  ciphertext: Uint8Array;
  /** Additional authenticated data */
  aad: Uint8Array;
  /** Encryption nonce */
  nonce: Uint8Array;
}

/**
 * SEAL encryption result
 * Returned from SEAL.encrypt() operation
 */
export interface SealEncryptionResult {
  /** Encrypted object bytes */
  encryptedObject: Uint8Array;
  /** Encryption key */
  key: Uint8Array;
}

/**
 * SEAL key server configuration
 * Represents a single key server in the SEAL network
 */
export interface SealKeyServer {
  /** Key server's Sui object ID */
  objectId: string;
  /** Key server's Sui address */
  address: string;
  /** BLS12-381 G1 public key (48 bytes compressed) */
  publicKey: Uint8Array;
  /** Server weight in threshold computation */
  weight: number;
}

/**
 * SEAL encryption metadata
 * Additional data stored with encrypted content
 */
export interface SealEncryptionMetadata {
  /** Address that can decrypt */
  encryptedFor: string;
  /** Market ID (if applicable) */
  marketId?: string;
  /** Encryption timestamp */
  timestamp: number;
  /** Package ID for access control */
  packageId: string;
  /** Unique encryption ID */
  id: string;
}

// ============================================================================
// Sealed Market Types
// ============================================================================

/**
 * Sealed market configuration
 * Privacy settings for a sealed market
 */
export interface SealedMarketConfig {
  /** Market's unique ID */
  marketId: string;
  /** SEAL key server addresses */
  keyServers: string[];
  /** BLS12-381 public keys (Base64 encoded) */
  publicKeys: string[];
  /** Threshold (e.g., 2 out of 3) */
  threshold: number;
  /** Package ID for this market */
  packageId: string;
}

/**
 * Sealed market data
 * Information about a privacy-preserving market
 */
export interface SealedMarket {
  /** Market ID */
  marketId: string;
  /** Market statement/question */
  statement: string;
  /** Category */
  category: string;
  /** Current YES probability (0-100) */
  currentProbability: number;
  /** Total volume traded (in MIST) */
  totalVolume: number;
  /** Liquidity parameter (b) */
  liquidityParam: number;
  /** Market end time */
  endTime: number;
  /** Whether market is resolved */
  isResolved: boolean;
  /** Outcome (if resolved) */
  outcome?: boolean;
  /** Privacy mode */
  privacyMode: 'private' | 'tee_compute';
  /** SEAL threshold */
  sealThreshold?: number;
  /** Number of trades (but not details) */
  tradeCount: number;
}

/**
 * User position in sealed market
 * Only visible to the user themselves
 */
export interface SealedMarketPosition {
  /** Market ID */
  marketId: string;
  /** User's address */
  userAddress: string;
  /** YES shares held */
  yesShares: number;
  /** NO shares held */
  noShares: number;
  /** Total amount invested (in MIST) */
  totalInvested: number;
}

/**
 * Sealed market statistics
 * Aggregate data only, no individual details
 */
export interface SealedMarketStats {
  /** Market ID */
  marketId: string;
  /** Current probability */
  currentProbability: number;
  /** Total volume */
  totalVolume: number;
  /** Number of trades */
  tradeCount: number;
  /** Number of unique traders */
  uniqueTraders: number;
  /** Liquidity parameter */
  liquidityParam: number;
  /** Total fees collected */
  totalFees: number;
}

// ============================================================================
// Trade Types
// ============================================================================

/**
 * Trade data to be encrypted
 * This gets encrypted with SEAL before submission
 */
export interface TradeData {
  /** Trade side: true = YES, false = NO */
  side: boolean;
  /** Amount in MIST */
  amount: number;
}

/**
 * Encrypted trade data
 * Result of encrypting TradeData with SEAL
 */
export interface EncryptedTradeData {
  /** Encrypted bytes (can be submitted to blockchain) */
  encryptedBytes: number[];
  /** Encryption ID */
  encryptionId: Uint8Array;
  /** Package ID bytes */
  packageIdBytes: Uint8Array;
}

/**
 * Derived keys request
 * Parameters for requesting keys from SEAL key servers
 */
export interface DerivedKeysRequest {
  /** Market ID */
  marketId: string;
  /** Encrypted object bytes */
  encryptedObject: number[];
  /** Encryption ID */
  encryptionId: Uint8Array;
  /** Package ID */
  packageId: string;
}

/**
 * Derived key from SEAL key server
 * BLS12-381 G1 point (48 bytes compressed)
 */
export type DerivedKey = number[];

// ============================================================================
// Event Types
// ============================================================================

/**
 * Sealed market created event
 * Emitted when a new sealed market is created
 */
export interface SealedMarketCreatedEvent {
  /** Market ID */
  market_id: string;
  /** Market statement */
  statement: string;
  /** Liquidity parameter */
  liquidity_param: number;
  /** Maximum loss */
  max_loss: number;
  /** Number of key servers */
  key_server_count: number;
  /** Threshold */
  threshold: number;
}

/**
 * Sealed trade executed event
 * Emitted when an encrypted trade is executed
 * PRIVACY: Contains NO trader, side, or amount information
 */
export interface SealedTradeExecutedEvent {
  /** Market ID */
  market_id: string;
  /** New YES probability (in basis points: 0-10000) */
  new_yes_probability: number;
  /** Total volume this trade (in MIST) */
  total_volume: number;
  /** Timestamp */
  timestamp: number;
  // NO trader address
  // NO trade side (YES/NO)
  // NO trade amount
}

/**
 * Sealed market resolved event
 * Emitted when market is resolved
 */
export interface SealedMarketResolvedEvent {
  /** Market ID */
  market_id: string;
  /** Outcome */
  outcome: boolean;
  /** Final YES probability (in basis points) */
  final_yes_probability: number;
}

// ============================================================================
// API Response Types
// ============================================================================

/**
 * API response for sealed markets list
 */
export interface SealedMarketsResponse {
  /** List of sealed markets */
  markets: SealedMarket[];
  /** Total count */
  total: number;
  /** Page limit */
  limit: number;
  /** Page offset */
  offset: number;
}

/**
 * API response for SEAL configuration
 */
export interface SealConfigResponse {
  /** Market ID */
  marketId: string;
  /** Key server addresses */
  keyServers: string[];
  /** Public keys (Base64) */
  publicKeys: string[];
  /** Threshold */
  threshold: number;
  /** Package ID */
  packageId: string;
}

/**
 * API response for market statistics
 */
export interface MarketStatsResponse extends SealedMarketStats {}

/**
 * API response for user positions
 */
export interface UserPositionsResponse extends SealedMarketPosition {}

/**
 * API response for price chart
 */
export interface PriceChartResponse {
  /** Market ID */
  marketId: string;
  /** Time interval */
  interval: string;
  /** Chart data points */
  data: Array<{
    /** Timestamp */
    timestamp: number;
    /** Probability at this time */
    probability: number;
    /** Volume in this bucket */
    volume: number;
  }>;
}

// ============================================================================
// Hook Types
// ============================================================================

/**
 * Return type for useSealedMarket hook
 */
export interface UseSealedMarketReturn {
  /** Execute encrypted trade */
  executeSealedTrade: (trade: TradeData) => Promise<void>;
  /** Loading state */
  isLoading: boolean;
  /** Error message */
  error: string | null;
}

/**
 * Return type for useSealedMarkets hook
 */
export interface UseSealedMarketsReturn {
  /** List of markets */
  markets: SealedMarket[];
  /** Loading state */
  isLoading: boolean;
  /** Error message */
  error: string | null;
  /** Refresh markets */
  refresh: () => Promise<void>;
}

// ============================================================================
// Form Types
// ============================================================================

/**
 * Form data for creating a sealed market
 */
export interface CreateSealedMarketForm {
  /** Market statement */
  statement: string;
  /** Description */
  description: string;
  /** Category */
  category: string;
  /** Close date/time */
  closeDate: string;
  /** Resolve date/time */
  resolveDate: string;
  /** Liquidity parameter (SUI) */
  liquidityParam: string;
  /** Initial funding (SUI) */
  initialFunding: string;
  /** SEAL threshold (1-3) */
  threshold: string;
}

/**
 * Form data for placing a sealed trade
 */
export interface SealedTradeForm {
  /** Trade side */
  side: 'YES' | 'NO';
  /** Amount (SUI) */
  amount: string;
}

// ============================================================================
// Utility Types
// ============================================================================

/**
 * Privacy mode for markets
 */
export type PrivacyMode = 'public' | 'anonymous' | 'private' | 'tee_compute';

/**
 * Market status
 */
export type MarketStatus = 'active' | 'closed' | 'resolved';

/**
 * BLS12-381 G1 point (compressed)
 * 48 bytes representing a point on the BLS12-381 curve
 */
export type BLS12381G1 = Uint8Array; // Must be exactly 48 bytes

/**
 * SEAL network type
 */
export type SealNetwork = 'testnet' | 'mainnet';

// ============================================================================
// Constants
// ============================================================================

/**
 * SEAL encryption constants
 */
export const SEAL_CONSTANTS = {
  /** BLS12-381 G1 point size (compressed) */
  G1_POINT_SIZE: 48,
  /** Minimum threshold */
  MIN_THRESHOLD: 1,
  /** Maximum threshold */
  MAX_THRESHOLD: 10,
  /** Default threshold */
  DEFAULT_THRESHOLD: 2,
  /** Encryption ID size */
  ENCRYPTION_ID_SIZE: 32,
} as const;

/**
 * Trade encoding constants
 */
export const TRADE_ENCODING = {
  /** Total bytes for encoded trade */
  TOTAL_SIZE: 9,
  /** Side byte offset */
  SIDE_OFFSET: 0,
  /** Side byte size */
  SIDE_SIZE: 1,
  /** Amount byte offset */
  AMOUNT_OFFSET: 1,
  /** Amount byte size (u64 little-endian) */
  AMOUNT_SIZE: 8,
} as const;

// ============================================================================
// Type Guards
// ============================================================================

/**
 * Check if object is a valid SEAL key server
 */
export function isSealKeyServer(obj: any): obj is SealKeyServer {
  return (
    obj &&
    typeof obj.objectId === 'string' &&
    typeof obj.address === 'string' &&
    obj.publicKey instanceof Uint8Array &&
    typeof obj.weight === 'number'
  );
}

/**
 * Check if object is a valid encrypted trade data
 */
export function isEncryptedTradeData(obj: any): obj is EncryptedTradeData {
  return (
    obj &&
    Array.isArray(obj.encryptedBytes) &&
    obj.encryptionId instanceof Uint8Array &&
    obj.packageIdBytes instanceof Uint8Array
  );
}

/**
 * Check if object is a valid trade data
 */
export function isTradeData(obj: any): obj is TradeData {
  return (
    obj &&
    typeof obj.side === 'boolean' &&
    typeof obj.amount === 'number' &&
    obj.amount > 0
  );
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * SEAL encryption error
 */
export class SealEncryptionError extends Error {
  constructor(message: string) {
    super(`SEAL Encryption Error: ${message}`);
    this.name = 'SealEncryptionError';
  }
}

/**
 * SEAL decryption error
 */
export class SealDecryptionError extends Error {
  constructor(message: string) {
    super(`SEAL Decryption Error: ${message}`);
    this.name = 'SealDecryptionError';
  }
}

/**
 * Key server error
 */
export class KeyServerError extends Error {
  constructor(message: string) {
    super(`Key Server Error: ${message}`);
    this.name = 'KeyServerError';
  }
}

/**
 * Invalid trade data error
 */
export class InvalidTradeDataError extends Error {
  constructor(message: string) {
    super(`Invalid Trade Data: ${message}`);
    this.name = 'InvalidTradeDataError';
  }
}
