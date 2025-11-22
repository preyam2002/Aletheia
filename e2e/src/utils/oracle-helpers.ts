/**
 * Oracle operation helpers for E2E tests
 */

import { Transaction } from "@mysten/sui/transactions";

/**
 * Create oracle capability
 */
export function createOracleCapabilityTx(
  tx: Transaction,
  packageId: string,
  existingOracleCapId: string,
  newOracleAddress: string
): void {
  tx.moveCall({
    target: `${packageId}::oracle::create_oracle_capability`,
    arguments: [
      tx.object(existingOracleCapId),
      tx.pure.address(newOracleAddress),
    ],
  });
}

/**
 * Transfer oracle capability
 */
export function transferOracleCapabilityTx(
  tx: Transaction,
  packageId: string,
  oracleCapId: string,
  newAddress: string
): void {
  tx.moveCall({
    target: `${packageId}::oracle::transfer_capability`,
    arguments: [tx.object(oracleCapId), tx.pure.address(newAddress)],
  });
}

/**
 * Resolve market transaction
 */
export function resolveMarketTx(
  tx: Transaction,
  packageId: string,
  marketId: string,
  winningOutcome: number,
  oracleCapId: string
): void {
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx.moveCall({
    target: `${packageId}::lmsr_market::resolve_market`,
    arguments: [
      tx.object(marketId),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(winningOutcome),
      tx.object(oracleCapId),
    ],
  });
}

/**
 * Resolve binary market transaction
 */
export function resolveBinaryMarketTx(
  tx: Transaction,
  packageId: string,
  marketId: string,
  outcome: boolean, // true = YES, false = NO
  oracleCapId: string
): void {
  // Clock object ID is 0x6 (well-known shared object in Sui)
  const CLOCK_OBJECT_ID = "0x6";
  tx.moveCall({
    target: `${packageId}::lmsr_market::resolve_binary_market`,
    arguments: [
      tx.object(marketId),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.bool(outcome),
      tx.object(oracleCapId),
    ],
  });
}

/**
 * Register oracle in reputation system
 */
export function registerOracleTx(
  tx: Transaction,
  packageId: string,
  registryId: string
): void {
  tx.moveCall({
    target: `${packageId}::oracle_reputation::register_oracle`,
    arguments: [tx.object(registryId)],
  });
}

/**
 * Record resolution in reputation system
 */
export function recordResolutionTx(
  tx: Transaction,
  packageId: string,
  reputationId: string,
  marketId: string,
  wasCorrect: boolean,
  confidence: number, // 0-100
  responseTimeMs: number
): void {
  tx.moveCall({
    target: `${packageId}::oracle_reputation::record_resolution`,
    arguments: [
      tx.object(reputationId),
      tx.pure.id(marketId),
      tx.pure.bool(wasCorrect),
      tx.pure.u64(confidence),
      tx.pure.u64(responseTimeMs),
    ],
  });
}

