//! Market state and position tracking
//!
//! This module maintains the private state that never leaves the TEE:
//! - User positions
//! - LMSR share counts
//! - Trade history

use std::collections::HashMap;
use serde::{Deserialize, Serialize};

use crate::lmsr::LmsrPricer;
use crate::types::{DecryptedTrade, MarketConfig, UserPosition};

/// Internal market state tracked by the TEE
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketState {
    pub config: MarketConfig,

    /// Shares sold per outcome (LMSR state)
    pub outcome_shares: Vec<u64>,

    /// User positions (address -> position)
    /// This is PRIVATE - never leaves TEE
    pub user_positions: HashMap<String, UserPosition>,

    /// Total volume processed
    pub total_volume: u64,

    /// Trade count
    pub trade_count: u64,

    /// Current nonce for state updates
    pub state_nonce: u64,

    /// Claim nonce counter per user
    pub claim_nonces: HashMap<String, u64>,

    /// Resolution state
    pub is_resolved: bool,
    pub winning_outcome: Option<u64>,

    /// LMSR pricer
    #[serde(skip)]
    pub pricer: Option<LmsrPricer>,
}

impl MarketState {
    /// Create new market state from config
    pub fn new(config: MarketConfig) -> Self {
        let outcome_count = config.outcome_count as usize;
        let pricer = LmsrPricer::new(config.liquidity_param, outcome_count);

        Self {
            config,
            outcome_shares: vec![0; outcome_count],
            user_positions: HashMap::new(),
            total_volume: 0,
            trade_count: 0,
            state_nonce: 0,
            claim_nonces: HashMap::new(),
            is_resolved: false,
            winning_outcome: None,
            pricer: Some(pricer),
        }
    }

    /// Process a decrypted trade
    /// Returns (cost, new_probabilities) or error
    pub fn process_trade(
        &mut self,
        trader: &str,
        trade: &DecryptedTrade,
    ) -> anyhow::Result<(u64, Vec<u64>)> {
        let pricer = self.pricer.as_ref()
            .ok_or_else(|| anyhow::anyhow!("Pricer not initialized"))?;

        // Validate outcome
        if trade.outcome_index as usize >= self.outcome_shares.len() {
            anyhow::bail!("Invalid outcome index");
        }

        // Calculate cost
        let cost = pricer.calculate_cost(
            &self.outcome_shares,
            trade.outcome_index as usize,
            trade.amount,
        )?;

        // Update shares
        self.outcome_shares[trade.outcome_index as usize] += trade.amount;

        // Update user position
        let position = self.user_positions
            .entry(trader.to_string())
            .or_insert_with(|| UserPosition {
                shares: vec![0; self.outcome_shares.len()],
                total_cost: 0,
            });

        position.shares[trade.outcome_index as usize] += trade.amount;
        position.total_cost += cost;

        // Update aggregates
        self.total_volume += cost;
        self.trade_count += 1;

        // Calculate new probabilities
        let probabilities = pricer.calculate_probabilities(&self.outcome_shares);

        Ok((cost, probabilities))
    }

    /// Get user position (for claim calculation)
    pub fn get_user_position(&self, user: &str) -> Option<&UserPosition> {
        self.user_positions.get(user)
    }

    /// Calculate winnings for a user
    pub fn calculate_winnings(&self, user: &str) -> u64 {
        if !self.is_resolved {
            return 0;
        }

        let winning_outcome = match self.winning_outcome {
            Some(o) => o as usize,
            None => return 0,
        };

        match self.user_positions.get(user) {
            Some(position) => {
                if winning_outcome < position.shares.len() {
                    position.shares[winning_outcome]
                } else {
                    0
                }
            }
            None => 0,
        }
    }

    /// Get next claim nonce for user
    pub fn get_next_claim_nonce(&mut self, user: &str) -> u64 {
        let nonce = self.claim_nonces.entry(user.to_string()).or_insert(0);
        *nonce += 1;
        *nonce
    }

    /// Resolve the market
    pub fn resolve(&mut self, winning_outcome: u64) -> anyhow::Result<Vec<u64>> {
        if self.is_resolved {
            anyhow::bail!("Market already resolved");
        }

        if winning_outcome as usize >= self.outcome_shares.len() {
            anyhow::bail!("Invalid winning outcome");
        }

        self.is_resolved = true;
        self.winning_outcome = Some(winning_outcome);

        // Calculate final probabilities
        let pricer = self.pricer.as_ref()
            .ok_or_else(|| anyhow::anyhow!("Pricer not initialized"))?;

        Ok(pricer.calculate_probabilities(&self.outcome_shares))
    }

    /// Get current probabilities
    pub fn get_probabilities(&self) -> Vec<u64> {
        match &self.pricer {
            Some(pricer) => pricer.calculate_probabilities(&self.outcome_shares),
            None => vec![5000; self.outcome_shares.len()], // 50% default
        }
    }

    /// Increment state nonce
    pub fn next_nonce(&mut self) -> u64 {
        self.state_nonce += 1;
        self.state_nonce
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_config() -> MarketConfig {
        MarketConfig {
            market_id: "test_market".to_string(),
            outcomes: vec!["YES".to_string(), "NO".to_string()],
            outcome_count: 2,
            liquidity_param: 1_000_000_000, // 1 SUI
            close_time: 0,
            resolve_time: 0,
            seal_key_servers: vec![],
            seal_public_keys: vec![],
            seal_threshold: 0,
        }
    }

    #[test]
    fn test_process_trade() {
        let config = create_test_config();
        let mut market = MarketState::new(config);

        let trade = DecryptedTrade {
            outcome_index: 0, // YES
            amount: 100_000_000, // 0.1 SUI worth of shares
        };

        let result = market.process_trade("0x123", &trade);
        assert!(result.is_ok());

        let (cost, probs) = result.unwrap();
        assert!(cost > 0);
        assert!(probs[0] > 5000); // YES probability should increase
        assert!(probs[1] < 5000); // NO probability should decrease
    }

    #[test]
    fn test_resolve_and_claim() {
        let config = create_test_config();
        let mut market = MarketState::new(config);

        // User buys YES shares
        let trade = DecryptedTrade {
            outcome_index: 0,
            amount: 100_000_000,
        };
        market.process_trade("0x123", &trade).unwrap();

        // Resolve to YES
        market.resolve(0).unwrap();

        // Calculate winnings
        let winnings = market.calculate_winnings("0x123");
        assert_eq!(winnings, 100_000_000);

        // Non-winner gets nothing
        let loser_winnings = market.calculate_winnings("0x456");
        assert_eq!(loser_winnings, 0);
    }
}
