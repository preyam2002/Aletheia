/**
 * Fee configuration and utilities for the prediction market
 */

// Fee configuration (matches contract TRADING_FEE_BPS)
export const TRADING_FEE_BPS = 30; // 0.3% fee in basis points
export const TRADING_FEE_PERCENTAGE = 0.003; // 0.3% as decimal

/**
 * Calculate trading fee from a price
 * @param price Price in SUI (can be decimal)
 * @returns Fee amount in SUI
 */
export function calculateTradingFee(price: number): number {
  return price * TRADING_FEE_PERCENTAGE;
}

/**
 * Calculate total cost including fee
 * @param price Base price in SUI
 * @returns Object with price, fee, and total
 */
export function calculateTotalCost(price: number): {
  price: number;
  fee: number;
  total: number;
  feePercentage: string;
} {
  const fee = calculateTradingFee(price);
  const total = price + fee;

  return {
    price,
    fee,
    total,
    feePercentage: `${(TRADING_FEE_PERCENTAGE * 100).toFixed(1)}%`,
  };
}

/**
 * Format a SUI amount for display
 * @param amount Amount in SUI
 * @param decimals Number of decimal places (default 4)
 * @returns Formatted string
 */
export function formatSuiAmount(amount: number, decimals: number = 4): string {
  return amount.toFixed(decimals);
}

/**
 * Convert MIST (smallest unit) to SUI
 * @param mist Amount in MIST (1 SUI = 1,000,000,000 MIST)
 * @returns Amount in SUI
 */
export function mistToSui(mist: number | bigint): number {
  return Number(mist) / 1_000_000_000;
}

/**
 * Convert SUI to MIST
 * @param sui Amount in SUI
 * @returns Amount in MIST
 */
export function suiToMist(sui: number): number {
  return Math.floor(sui * 1_000_000_000);
}

/**
 * Get treasury ID from environment
 * @returns Treasury object ID or null
 */
export function getTreasuryId(): string | null {
  const treasuryId = process.env.NEXT_PUBLIC_TREASURY_ID;
  if (!treasuryId) {
    return null;
  }
  // Trim whitespace and validate it looks like a Sui object ID (starts with 0x and is hex)
  const trimmed = treasuryId.trim();
  if (trimmed.startsWith("0x") && /^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed;
  }
  // If it doesn't match the format, still return it but log a warning
  console.warn(
    "Treasury ID does not match expected Sui object ID format:",
    trimmed
  );
  return trimmed;
}

/**
 * Check if treasury is configured
 * @returns true if treasury ID is set
 */
export function isTreasuryConfigured(): boolean {
  return !!getTreasuryId();
}

/**
 * Format fee breakdown for display
 * @param price Base price
 * @returns Formatted fee breakdown object
 */
export function formatFeeBreakdown(price: number): {
  displayPrice: string;
  displayFee: string;
  displayTotal: string;
  feePercentage: string;
} {
  const {
    price: basePrice,
    fee,
    total,
    feePercentage,
  } = calculateTotalCost(price);

  return {
    displayPrice: formatSuiAmount(basePrice),
    displayFee: formatSuiAmount(fee),
    displayTotal: formatSuiAmount(total),
    feePercentage,
  };
}
