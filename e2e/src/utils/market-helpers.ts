/**
 * Market operation helpers for E2E tests
 */

import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { getMarket } from "./test-helpers";

export interface MarketState {
  id: string;
  statement: string;
  outcomeCount: number;
  outcomes: string[];
  qYes?: number;
  qNo?: number;
  outcomeShares?: Record<number, number>;
  balance: number;
  isResolved: boolean;
  winningOutcome?: number;
  resolveTime?: number;
  closeTime?: number;
}

/**
 * Get market state
 */
export async function getMarketState(
  client: SuiClient,
  marketId: string
): Promise<MarketState> {
  const market = await getMarket(client, marketId);
  if (!market.data || market.data.content?.dataType !== "moveObject") {
    throw new Error("Invalid market object");
  }

  const fields = market.data.content.fields as Record<string, unknown>;

  // Handle both LMSRMarket and SealedLMSRMarket structures
  const outcomeCount = Number(fields.outcome_count || 0);
  const outcomes = (fields.outcomes as string[]) || [];

  // For binary markets, extract q_yes and q_no if available
  let qYes: number | undefined;
  let qNo: number | undefined;
  if (outcomeCount === 2 && "q_yes" in fields) {
    qYes = Number(fields.q_yes || 0);
    qNo = Number(fields.q_no || 0);
  }

  // For multi-outcome markets, extract outcome_shares
  let outcomeShares: Record<number, number> | undefined;
  if (outcomeCount > 2 && "outcome_shares" in fields) {
    // outcome_shares is a VecMap, need to parse it
    // This is a simplified version - actual parsing depends on VecMap structure
    outcomeShares = {};
  }

  return {
    id: marketId,
    statement: fields.statement as string,
    outcomeCount,
    outcomes,
    qYes,
    qNo,
    outcomeShares,
    balance: Number(fields.balance || 0),
    isResolved: fields.is_resolved as boolean,
    winningOutcome: fields.winning_outcome
      ? Number((fields.winning_outcome as { vec?: number[] })?.vec?.[0] ?? 0)
      : undefined,
    resolveTime: fields.resolve_time ? Number(fields.resolve_time) : undefined,
    closeTime: fields.close_time ? Number(fields.close_time) : undefined,
  };
}

/**
 * Calculate LMSR probability for binary market
 */
export function calculateLMSRProbability(
  qYes: number,
  qNo: number,
  liquidityParam: number
): { probYes: number; probNo: number } {
  if (qYes === 0 && qNo === 0) {
    return { probYes: 0.5, probNo: 0.5 };
  }

  const expYes = Math.exp(qYes / liquidityParam);
  const expNo = Math.exp(qNo / liquidityParam);
  const sum = expYes + expNo;

  return {
    probYes: expYes / sum,
    probNo: expNo / sum,
  };
}

/**
 * Create market transaction builder
 */
export function createMarketTx(
  tx: Transaction,
  packageId: string,
  statement: string,
  outcomes: string[],
  closeTime: number,
  resolveTime: number,
  walrusCid: string,
  liquidityParam: number,
  initialFunding: bigint
): Transaction {
  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  if (outcomes.length === 2) {
    // Binary market
    tx.moveCall({
      target: `${packageId}::lmsr_market::create_binary_market`,
      arguments: [
        tx.pure.string(statement),
        tx.pure.u64(closeTime),
        tx.pure.u64(resolveTime),
        tx.pure.string(walrusCid),
        tx.pure.u64(liquidityParam),
        fundingCoin,
      ],
    });
  } else {
    // Multi-outcome market
    tx.moveCall({
      target: `${packageId}::lmsr_market::create_market`,
      arguments: [
        tx.pure.string(statement),
        tx.pure.vector("string", outcomes),
        tx.pure.u64(closeTime),
        tx.pure.u64(resolveTime),
        tx.pure.string(walrusCid),
        tx.pure.u64(liquidityParam),
        fundingCoin,
      ],
    });
  }

  return fundingCoin;
}

