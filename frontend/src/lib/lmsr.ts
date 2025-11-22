/**
 * LMSR (Logarithmic Market Scoring Rule) calculations for the frontend
 * Matches the Move contract implementation
 */

/**
 * Calculate LMSR cost function: C(q) = b * ln(e^(q_yes/b) + e^(q_no/b))
 *
 * @param qYes Total YES shares (in MIST)
 * @param qNo Total NO shares (in MIST)
 * @param liquidityParam The 'b' parameter (market depth, in MIST)
 * @returns Cost in SUI
 */
export function calculateLMSRCost(
  qYes: number,
  qNo: number,
  liquidityParam: number
): number {
  // Convert from MIST to SUI for calculation
  const qYesSui = qYes / 1_000_000_000;
  const qNoSui = qNo / 1_000_000_000;
  const bSui = liquidityParam / 1_000_000_000;

  // Avoid log(0) - handle initial state
  if (qYesSui === 0 && qNoSui === 0) {
    return bSui * Math.log(2);
  }

  // C(q) = b * ln(e^(q_yes/b) + e^(q_no/b))
  const expYes = Math.exp(qYesSui / bSui);
  const expNo = Math.exp(qNoSui / bSui);
  const sum = expYes + expNo;

  return bSui * Math.log(sum);
}

/**
 * Calculate cost to buy N shares of a specific outcome
 * Cost = C(q_new) - C(q_current)
 *
 * @param currentQYes Current YES shares (in MIST)
 * @param currentQNo Current NO shares (in MIST)
 * @param outcomeToBuy 0 for YES, 1 for NO
 * @param sharesToBuy Number of shares to buy (in MIST)
 * @param liquidityParam The 'b' parameter (in MIST)
 * @returns Cost in SUI
 */
export function calculateBuyCost(
  currentQYes: number,
  currentQNo: number,
  outcomeToBuy: 0 | 1,
  sharesToBuy: number,
  liquidityParam: number
): number {
  const currentCost = calculateLMSRCost(currentQYes, currentQNo, liquidityParam);

  // Calculate new shares after purchase
  const newQYes = outcomeToBuy === 0 ? currentQYes + sharesToBuy : currentQYes;
  const newQNo = outcomeToBuy === 1 ? currentQNo + sharesToBuy : currentQNo;

  const newCost = calculateLMSRCost(newQYes, newQNo, liquidityParam);

  return newCost - currentCost;
}

/**
 * Calculate refund for selling N shares of a specific outcome
 * Refund = C(q_current) - C(q_new)
 *
 * @param currentQYes Current YES shares (in MIST)
 * @param currentQNo Current NO shares (in MIST)
 * @param outcomeToSell 0 for YES, 1 for NO
 * @param sharesToSell Number of shares to sell (in MIST)
 * @param liquidityParam The 'b' parameter (in MIST)
 * @returns Refund in SUI
 */
export function calculateSellRefund(
  currentQYes: number,
  currentQNo: number,
  outcomeToSell: 0 | 1,
  sharesToSell: number,
  liquidityParam: number
): number {
  const currentCost = calculateLMSRCost(currentQYes, currentQNo, liquidityParam);

  // Calculate new shares after sale
  const newQYes = outcomeToSell === 0 ? currentQYes - sharesToSell : currentQYes;
  const newQNo = outcomeToSell === 1 ? currentQNo - sharesToSell : currentQNo;

  const newCost = calculateLMSRCost(newQYes, newQNo, liquidityParam);

  return currentCost - newCost;
}

/**
 * Estimate the number of shares you can buy with a given payment amount
 * Uses binary search to find the quantity that gives approximately the right cost
 * Conservative: ensures cost < payment with margin for rounding errors
 *
 * @param paymentSui Payment amount in SUI
 * @param currentQYes Current YES shares
 * @param currentQNo Current NO shares
 * @param outcomeToBuy 0 for YES, 1 for NO
 * @param liquidityParam The 'b' parameter
 * @returns Estimated number of shares in MIST
 */
export function estimateSharesFromPayment(
  paymentSui: number,
  currentQYes: number,
  currentQNo: number,
  outcomeToBuy: 0 | 1,
  liquidityParam: number
): number {
  // Add 0.5% margin for rounding differences between JS floats and contract fixed-point
  const effectivePaymentSui = paymentSui * 0.995;
  const paymentMist = effectivePaymentSui * 1_000_000_000;

  // Binary search for the right quantity
  let minShares = 0;
  let maxShares = paymentMist * 2; // Upper bound estimate
  let bestShares = 0;

  // Binary search iterations
  for (let i = 0; i < 50; i++) {
    const midShares = Math.floor((minShares + maxShares) / 2);

    if (midShares === 0) break;

    const cost = calculateBuyCost(
      currentQYes,
      currentQNo,
      outcomeToBuy,
      midShares,
      liquidityParam
    );

    const costMist = cost * 1_000_000_000;

    if (costMist < paymentMist) {
      // Can buy more shares
      bestShares = midShares;
      minShares = midShares + 1;
    } else {
      // Too expensive
      maxShares = midShares - 1;
    }
  }

  return bestShares;
}

/**
 * Format shares for display (convert from MIST to readable format)
 * @param sharesMist Shares in MIST
 * @returns Formatted string
 */
export function formatShares(sharesMist: number): string {
  const sharesSui = sharesMist / 1_000_000_000;
  return sharesSui.toFixed(6);
}
