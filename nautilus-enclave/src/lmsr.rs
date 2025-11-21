//! LMSR (Logarithmic Market Scoring Rule) pricing logic
//!
//! Cost function: C(q) = b * ln(sum(e^(q_i/b)))
//! Price for outcome i: P(i) = e^(q_i/b) / sum(e^(q_j/b))

/// LMSR pricer for prediction markets
#[derive(Debug, Clone)]
pub struct LmsrPricer {
    /// Liquidity parameter (b) in MIST
    pub liquidity_param: u64,
    /// Number of outcomes
    pub outcome_count: usize,
}

impl LmsrPricer {
    pub fn new(liquidity_param: u64, outcome_count: usize) -> Self {
        Self {
            liquidity_param,
            outcome_count,
        }
    }

    /// Calculate cost to buy `shares` of `outcome`
    /// Cost = C(q + delta) - C(q)
    pub fn calculate_cost(
        &self,
        current_shares: &[u64],
        outcome: usize,
        shares: u64,
    ) -> anyhow::Result<u64> {
        if outcome >= current_shares.len() {
            anyhow::bail!("Invalid outcome index");
        }

        let b = self.liquidity_param as f64;

        // Calculate current cost C(q)
        let current_cost = self.calculate_total_cost_f64(current_shares, b);

        // Calculate new shares
        let mut new_shares = current_shares.to_vec();
        new_shares[outcome] += shares;

        // Calculate new cost C(q + delta)
        let new_cost = self.calculate_total_cost_f64(&new_shares, b);

        // Cost to buy = C(new) - C(old)
        let cost = new_cost - current_cost;

        // Ensure non-negative and convert to u64
        if cost < 0.0 {
            Ok(1) // Minimum cost
        } else {
            Ok(cost.ceil() as u64)
        }
    }

    /// Calculate total cost function: C(q) = b * ln(sum(e^(q_i/b)))
    fn calculate_total_cost_f64(&self, shares: &[u64], b: f64) -> f64 {
        let sum_exp: f64 = shares.iter()
            .map(|&q| {
                let q_f = q as f64;
                (q_f / b).exp()
            })
            .sum();

        b * sum_exp.ln()
    }

    /// Calculate probabilities for all outcomes
    /// P(i) = e^(q_i/b) / sum(e^(q_j/b))
    /// Returns probabilities in basis points (0-10000)
    pub fn calculate_probabilities(&self, shares: &[u64]) -> Vec<u64> {
        let b = self.liquidity_param as f64;

        // Calculate exp values
        let exp_values: Vec<f64> = shares.iter()
            .map(|&q| (q as f64 / b).exp())
            .collect();

        let sum_exp: f64 = exp_values.iter().sum();

        // Calculate probabilities in basis points
        exp_values.iter()
            .map(|&exp_q| {
                let prob = exp_q / sum_exp;
                (prob * 10000.0).round() as u64
            })
            .collect()
    }

    /// Calculate probability for a single outcome
    pub fn calculate_probability(&self, shares: &[u64], outcome: usize) -> u64 {
        let probs = self.calculate_probabilities(shares);
        probs.get(outcome).copied().unwrap_or(0)
    }

    /// Calculate initial cost: C(0,0,...) = b * ln(n)
    pub fn initial_cost(&self) -> u64 {
        let b = self.liquidity_param as f64;
        let n = self.outcome_count as f64;
        (b * n.ln()).ceil() as u64
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_initial_probabilities() {
        let pricer = LmsrPricer::new(1_000_000_000, 2);
        let shares = vec![0, 0];
        let probs = pricer.calculate_probabilities(&shares);

        // Should be 50/50 for binary market
        assert_eq!(probs.len(), 2);
        assert!((probs[0] as i64 - 5000).abs() < 10); // Allow small rounding
        assert!((probs[1] as i64 - 5000).abs() < 10);
    }

    #[test]
    fn test_buy_increases_probability() {
        let pricer = LmsrPricer::new(1_000_000_000, 2);
        let mut shares = vec![0, 0];

        // Buy YES shares
        shares[0] += 100_000_000;

        let probs = pricer.calculate_probabilities(&shares);

        // YES probability should be higher
        assert!(probs[0] > 5000);
        assert!(probs[1] < 5000);
    }

    #[test]
    fn test_cost_calculation() {
        let pricer = LmsrPricer::new(1_000_000_000, 2);
        let shares = vec![0, 0];

        let cost = pricer.calculate_cost(&shares, 0, 100_000_000).unwrap();

        // Cost should be positive
        assert!(cost > 0);
    }

    #[test]
    fn test_multi_outcome() {
        let pricer = LmsrPricer::new(1_000_000_000, 4);
        let shares = vec![0, 0, 0, 0];
        let probs = pricer.calculate_probabilities(&shares);

        // Should be 25% each for 4 outcomes
        assert_eq!(probs.len(), 4);
        for prob in &probs {
            assert!(((*prob as i64) - 2500).abs() < 10);
        }
    }
}
