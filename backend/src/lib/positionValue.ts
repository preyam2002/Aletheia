/**
 * Position value calculation using actual on-chain LMSR cost function
 *
 * This module provides functions to calculate actual position values
 * rather than using the approximation: shares * probability
 *
 * The LMSR formula for position value is:
 * Value = C(q_current) - C(q_after_selling_shares)
 * Where C(q) = b * ln(sum(e^(q_i/b)))
 */

import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";

interface PositionValueResult {
  beforeFee: number; // Value before fee (in MIST)
  fee: number; // Trading fee (in MIST)
  afterFee: number; // Value after fee (in MIST)
  approximation: number; // For comparison: shares * probability / 10000
  difference: number; // Difference: actual - approximation (in MIST)
  differencePercent: number; // Percentage difference
}

// In-memory cache for position values
interface CacheEntry {
  value: PositionValueResult;
  timestamp: number;
}

const positionValueCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5000; // 5 seconds cache TTL

/**
 * Clear the position value cache (useful for testing)
 */
export function clearPositionValueCache(): void {
  positionValueCache.clear();
}

/**
 * Get cache key for a position
 */
function getCacheKey(marketId: string, userAddress: string, outcomeIndex: number): string {
  return `${marketId}:${userAddress}:${outcomeIndex}`;
}

/**
 * Get cached position value if available and not expired
 */
function getCachedValue(marketId: string, userAddress: string, outcomeIndex: number): PositionValueResult | null {
  const key = getCacheKey(marketId, userAddress, outcomeIndex);
  const entry = positionValueCache.get(key);

  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > CACHE_TTL_MS) {
    positionValueCache.delete(key);
    return null;
  }

  return entry.value;
}

/**
 * Cache a position value
 */
function setCachedValue(marketId: string, userAddress: string, outcomeIndex: number, value: PositionValueResult): void {
  const key = getCacheKey(marketId, userAddress, outcomeIndex);
  positionValueCache.set(key, {
    value,
    timestamp: Date.now(),
  });
}

/**
 * Get actual position value for a user's shares using on-chain calculation
 * @param rpcUrl - Sui RPC endpoint
 * @param marketId - Market object ID
 * @param userAddress - User wallet address
 * @param outcomeIndex - Outcome index (0 for YES/first outcome, 1 for NO/second, etc.)
 * @param packageId - Package ID of deployed contract
 * @returns Position value breakdown (before fee, fee, after fee)
 */
export async function getActualPositionValue(
  rpcUrl: string,
  marketId: string,
  userAddress: string,
  outcomeIndex: number,
  packageId: string
): Promise<PositionValueResult | null> {
  // Check cache first
  const cached = getCachedValue(marketId, userAddress, outcomeIndex);
  if (cached) {
    return cached;
  }

  try {
    const client = new SuiClient({ url: rpcUrl });

    // Create transaction to call the view function
    const tx = new Transaction();
    tx.setSender(userAddress);
    tx.moveCall({
      target: `${packageId}::lmsr_market::calculate_position_refund`,
      arguments: [
        tx.object(marketId),
        tx.pure.address(userAddress),
        tx.pure.u64(BigInt(outcomeIndex)),
      ],
    });

    const response = await client.devInspectTransactionBlock({
      sender: userAddress,
      transactionBlock: await tx.build({ client }),
    });

    if (!response.results || !response.results[0]) {
      console.warn(
        `⚠️  No result from devInspect for market ${marketId}, user ${userAddress}`
      );
      return null;
    }

    const executionResult = response.results[0];
    if (!("returnValues" in executionResult) || !executionResult.returnValues) {
      console.warn(
        `⚠️  No return values from calculate_position_refund for ${userAddress} in ${marketId}`
      );
      if ("error" in executionResult && executionResult.error) {
        console.warn(`   Error: ${executionResult.error}`);
      }
      return null;
    }

    const values = executionResult.returnValues;
    if (values.length < 3) {
      console.warn(
        `⚠️  Expected 3 return values, got ${values.length} for ${userAddress} in ${marketId}`
      );
      return null;
    }

    // Decode Uint8Array values as little-endian u64
    const decodeU64 = (bytes: Uint8Array | number[]): number => {
      const arr = Array.isArray(bytes) ? new Uint8Array(bytes) : bytes;
      let value = 0n;
      for (let i = 0; i < Math.min(8, arr.length); i++) {
        value += BigInt(arr[i]) << (BigInt(i) * 8n);
      }
      return Number(value);
    };

    const beforeFee = decodeU64(values[0][0] as Uint8Array | number[]);
    const fee = decodeU64(values[1][0] as Uint8Array | number[]);
    const afterFee = decodeU64(values[2][0] as Uint8Array | number[]);

    // Log if contract returned 0
    if (afterFee === 0) {
      console.warn(
        `⚠️  Contract returned 0 for position value: user=${userAddress}, outcome=${outcomeIndex}, market=${marketId}`
      );
      console.warn(`   This could mean: (1) No shares, (2) Refund < fee, or (3) Contract error`);
    }

    const result: PositionValueResult = {
      beforeFee,
      fee,
      afterFee,
      approximation: 0, // Will be set by caller if needed
      difference: 0,
      differencePercent: 0,
    };

    // Cache the result
    setCachedValue(marketId, userAddress, outcomeIndex, result);

    return result;
  } catch (error) {
    console.error(
      `Error calculating actual position value for user ${userAddress} in ${marketId}:`,
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
}

/**
 * Compare approximate value (shares * probability) with actual value from LMSR
 * @param userShares - User's shares (in MIST)
 * @param probability - Current probability in basis points (0-10000)
 * @param actualValue - Actual value from on-chain (in MIST)
 * @returns Object with both values and difference
 */
export function comparePositionValues(
  userShares: number,
  probability: number,
  actualValue: number
): {
  approximation: number;
  actual: number;
  difference: number;
  differencePercent: number;
  isUndervalued: boolean;
  isOvervalued: boolean;
} {
  // Approximation: shares * (probability / 10000)
  const approximation = Math.floor((userShares * probability) / 10000);
  const difference = actualValue - approximation;
  const differencePercent =
    approximation > 0 ? (difference / approximation) * 100 : 0;

  return {
    approximation,
    actual: actualValue,
    difference,
    differencePercent,
    isUndervalued: difference < 0, // Actual is less than approximation
    isOvervalued: difference > 0, // Actual is more than approximation
  };
}

/**
 * Get binary market position values for a user
 * @param rpcUrl - Sui RPC endpoint
 * @param marketId - Market object ID
 * @param userAddress - User wallet address
 * @param packageId - Package ID of deployed contract
 * @returns { yesValue, noValue, totalValue }
 */
export async function getBinaryPositionValues(
  rpcUrl: string,
  marketId: string,
  userAddress: string,
  packageId: string
): Promise<{
  yes: PositionValueResult | null;
  no: PositionValueResult | null;
  total: number;
} | null> {
  try {
    const [yesResult, noResult] = await Promise.all([
      getActualPositionValue(rpcUrl, marketId, userAddress, 0, packageId),
      getActualPositionValue(rpcUrl, marketId, userAddress, 1, packageId),
    ]);

    // If both results are null, return null (error case)
    if (!yesResult && !noResult) {
      return null;
    }

    const totalValue =
      (yesResult?.afterFee || 0) + (noResult?.afterFee || 0);

    return {
      yes: yesResult,
      no: noResult,
      total: totalValue,
    };
  } catch (error) {
    console.error(`Error getting binary position values:`, error);
    return null;
  }
}
