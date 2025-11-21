//! Type definitions for the enclave

use serde::{Deserialize, Serialize};

/// Trade data after decryption
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecryptedTrade {
    pub outcome_index: u8,
    pub amount: u64,
}

/// Encrypted trade event from chain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedTradeEvent {
    pub market_id: String,
    pub encrypted_data: Vec<u8>,
    pub encryption_id: Vec<u8>,
    pub sender: String,
    pub payment_amount: u64,
    pub timestamp: u64,
}

/// State update to submit to chain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateUpdate {
    pub market_id: String,
    pub outcome_probabilities: Vec<u64>,
    pub volume_delta: u64,
    pub trade_count_delta: u64,
    pub nonce: u64,
    pub timestamp_ms: u64,
    pub signature: Vec<u8>,
}

/// Claim approval signed by TEE
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimApproval {
    pub market_id: String,
    pub user: String,
    pub amount: u64,
    pub nonce: u64,
    pub timestamp_ms: u64,
    pub signature: Vec<u8>,
}

/// Resolution data signed by TEE (oracle)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Resolution {
    pub market_id: String,
    pub winning_outcome: u64,
    pub final_probabilities: Vec<u64>,
    pub timestamp_ms: u64,
    pub signature: Vec<u8>,
}

/// User position in a market
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct UserPosition {
    pub shares: Vec<u64>,  // Shares per outcome
    pub total_cost: u64,
}

/// Market configuration from chain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketConfig {
    pub market_id: String,
    pub outcomes: Vec<String>,
    pub outcome_count: u64,
    pub liquidity_param: u64,
    pub close_time: u64,
    pub resolve_time: u64,
    pub seal_key_servers: Vec<String>,
    pub seal_public_keys: Vec<Vec<u8>>,
    pub seal_threshold: u8,
}

// ========== BCS-compatible structs for signing ==========

/// Intent message wrapper (must match Move struct exactly)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntentMessage<T> {
    pub intent: u8,
    pub timestamp_ms: u64,
    pub payload: T,
}

/// State update payload (must match Move struct exactly)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateUpdatePayload {
    pub market_id: [u8; 32],  // ID is 32 bytes
    pub outcome_probabilities: Vec<u64>,
    pub volume_delta: u64,
    pub trade_count_delta: u64,
    pub nonce: u64,
}

/// Claim approval payload (must match Move struct exactly)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimApprovalPayload {
    pub market_id: [u8; 32],
    pub user: [u8; 32],  // address is 32 bytes
    pub amount: u64,
    pub nonce: u64,
}

/// Resolution payload (must match Move struct exactly)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResolutionPayload {
    pub market_id: [u8; 32],
    pub winning_outcome: u64,
    pub final_probabilities: Vec<u64>,
}

// Intent scope constants (must match Move constants)
pub const INTENT_STATE_UPDATE: u8 = 1;
pub const INTENT_CLAIM_APPROVAL: u8 = 2;
pub const INTENT_RESOLUTION: u8 = 3;
