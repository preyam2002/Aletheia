/**
 * Oracle Reputation Service
 *
 * NOTE: This service no longer fetches data from the blockchain.
 * All reputation data is now synced via events (OracleReputationUpdated events)
 * and stored in the database. This file only contains utility functions.
 */

export interface OnChainOracleReputation {
  oracle_address: string;
  total_resolutions: number;
  correct_resolutions: number;
  incorrect_resolutions: number;
  calibration_score: number;
  average_response_time_ms: number;
  stake_amount: number;
  slashed_amount: number;
  reputation_score: number;
  created_at: number;
  last_updated: number;
}

/**
 * Calculate accuracy percentage from reputation data
 */
export function calculateAccuracy(reputation: OnChainOracleReputation): number {
  if (reputation.total_resolutions === 0) {
    return 0;
  }
  return (reputation.correct_resolutions / reputation.total_resolutions) * 100;
}
