//! HTTP handlers for the enclave API

use std::sync::Arc;
use axum::{
    extract::{Path, State},
    Json,
};
use ed25519_dalek::Signer;
use serde::{Deserialize, Serialize};

use crate::types::{
    ClaimApproval, ClaimApprovalPayload, DecryptedTrade, EncryptedTradeEvent,
    IntentMessage, Resolution, ResolutionPayload, StateUpdate, StateUpdatePayload,
    UserPosition, INTENT_CLAIM_APPROVAL, INTENT_RESOLUTION, INTENT_STATE_UPDATE,
};
use crate::AppState;

// ========== Response Types ==========

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: String,
    pub enclave: bool,
}

#[derive(Serialize)]
pub struct AttestationResponse {
    pub attestation_document: String,
    pub public_key: String,
}

#[derive(Serialize)]
pub struct PublicKeyResponse {
    pub public_key: String,
}

#[derive(Serialize)]
pub struct PositionResponse {
    pub market_id: String,
    pub user: String,
    pub shares: Vec<u64>,
    pub total_cost: u64,
    pub found: bool,
}

#[derive(Deserialize)]
pub struct ProcessTradeRequest {
    pub market_id: String,
    pub encrypted_data: String,  // hex encoded
    pub encryption_id: String,   // hex encoded
    pub sender: String,
    pub payment_amount: u64,
}

#[derive(Deserialize)]
pub struct ResolveRequest {
    pub winning_outcome: u64,
}

#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
}

// ========== Handlers ==========

/// Health check endpoint
pub async fn health_check() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "healthy".to_string(),
        enclave: true,
    })
}

/// Get attestation document for enclave registration
pub async fn get_attestation(
    State(state): State<Arc<AppState>>,
) -> Json<AttestationResponse> {
    // In production, this would return actual AWS Nitro attestation
    // For now, return the public key
    let public_key = state.signing_key.verifying_key();

    Json(AttestationResponse {
        attestation_document: "mock_attestation".to_string(),
        public_key: hex::encode(public_key.as_bytes()),
    })
}

/// Get enclave public key
pub async fn get_public_key(
    State(state): State<Arc<AppState>>,
) -> Json<PublicKeyResponse> {
    let public_key = state.signing_key.verifying_key();

    Json(PublicKeyResponse {
        public_key: hex::encode(public_key.as_bytes()),
    })
}

/// Get user position in a market
pub async fn get_position(
    State(state): State<Arc<AppState>>,
    Path((market_id, user)): Path<(String, String)>,
) -> Json<PositionResponse> {
    let markets = state.markets.read().await;

    match markets.get(&market_id) {
        Some(market_state) => {
            match market_state.get_user_position(&user) {
                Some(position) => Json(PositionResponse {
                    market_id,
                    user,
                    shares: position.shares.clone(),
                    total_cost: position.total_cost,
                    found: true,
                }),
                None => Json(PositionResponse {
                    market_id,
                    user,
                    shares: vec![],
                    total_cost: 0,
                    found: false,
                }),
            }
        }
        None => Json(PositionResponse {
            market_id,
            user,
            shares: vec![],
            total_cost: 0,
            found: false,
        }),
    }
}

/// Request claim signature for winnings
pub async fn request_claim(
    State(state): State<Arc<AppState>>,
    Path((market_id, user)): Path<(String, String)>,
) -> Result<Json<ClaimApproval>, Json<ErrorResponse>> {
    let mut markets = state.markets.write().await;

    let market_state = markets.get_mut(&market_id)
        .ok_or_else(|| Json(ErrorResponse {
            error: "Market not found".to_string(),
        }))?;

    if !market_state.is_resolved {
        return Err(Json(ErrorResponse {
            error: "Market not resolved".to_string(),
        }));
    }

    // Calculate winnings
    let amount = market_state.calculate_winnings(&user);

    if amount == 0 {
        return Err(Json(ErrorResponse {
            error: "No winnings to claim".to_string(),
        }));
    }

    // Get next nonce
    let nonce = market_state.get_next_claim_nonce(&user);

    // Create payload
    let market_id_bytes = hex::decode(&market_id.replace("0x", ""))
        .map_err(|_| Json(ErrorResponse {
            error: "Invalid market ID".to_string(),
        }))?;

    let user_bytes = hex::decode(&user.replace("0x", ""))
        .map_err(|_| Json(ErrorResponse {
            error: "Invalid user address".to_string(),
        }))?;

    let mut market_id_arr = [0u8; 32];
    let mut user_arr = [0u8; 32];
    market_id_arr.copy_from_slice(&market_id_bytes[..32.min(market_id_bytes.len())]);
    user_arr.copy_from_slice(&user_bytes[..32.min(user_bytes.len())]);

    let payload = ClaimApprovalPayload {
        market_id: market_id_arr,
        user: user_arr,
        amount,
        nonce,
    };

    let timestamp_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64;

    let intent_msg = IntentMessage {
        intent: INTENT_CLAIM_APPROVAL,
        timestamp_ms,
        payload,
    };

    // Serialize and sign
    let msg_bytes = bcs::to_bytes(&intent_msg)
        .map_err(|e| Json(ErrorResponse {
            error: format!("Serialization error: {}", e),
        }))?;

    let signature = state.signing_key.sign(&msg_bytes);

    Ok(Json(ClaimApproval {
        market_id: market_id.clone(),
        user: user.clone(),
        amount,
        nonce,
        timestamp_ms,
        signature: signature.to_bytes().to_vec(),
    }))
}

/// Manually process a trade (for testing)
pub async fn process_trade_manual(
    State(state): State<Arc<AppState>>,
    Json(request): Json<ProcessTradeRequest>,
) -> Result<Json<StateUpdate>, Json<ErrorResponse>> {
    let encrypted_data = hex::decode(&request.encrypted_data)
        .map_err(|_| Json(ErrorResponse {
            error: "Invalid encrypted data".to_string(),
        }))?;

    let encryption_id = hex::decode(&request.encryption_id)
        .map_err(|_| Json(ErrorResponse {
            error: "Invalid encryption ID".to_string(),
        }))?;

    // Process the trade
    let state_update = process_encrypted_trade(
        state,
        request.market_id,
        encrypted_data,
        encryption_id,
        request.sender,
        request.payment_amount,
    ).await.map_err(|e| Json(ErrorResponse {
        error: e.to_string(),
    }))?;

    Ok(Json(state_update))
}

/// Resolve a market (oracle function)
pub async fn resolve_market(
    State(state): State<Arc<AppState>>,
    Path(market_id): Path<String>,
    Json(request): Json<ResolveRequest>,
) -> Result<Json<Resolution>, Json<ErrorResponse>> {
    let mut markets = state.markets.write().await;

    let market_state = markets.get_mut(&market_id)
        .ok_or_else(|| Json(ErrorResponse {
            error: "Market not found".to_string(),
        }))?;

    // Resolve the market
    let final_probabilities = market_state.resolve(request.winning_outcome)
        .map_err(|e| Json(ErrorResponse {
            error: e.to_string(),
        }))?;

    // Create resolution payload
    let market_id_bytes = hex::decode(&market_id.replace("0x", ""))
        .map_err(|_| Json(ErrorResponse {
            error: "Invalid market ID".to_string(),
        }))?;

    let mut market_id_arr = [0u8; 32];
    market_id_arr.copy_from_slice(&market_id_bytes[..32.min(market_id_bytes.len())]);

    let payload = ResolutionPayload {
        market_id: market_id_arr,
        winning_outcome: request.winning_outcome,
        final_probabilities: final_probabilities.clone(),
    };

    let timestamp_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64;

    let intent_msg = IntentMessage {
        intent: INTENT_RESOLUTION,
        timestamp_ms,
        payload,
    };

    // Serialize and sign
    let msg_bytes = bcs::to_bytes(&intent_msg)
        .map_err(|e| Json(ErrorResponse {
            error: format!("Serialization error: {}", e),
        }))?;

    let signature = state.signing_key.sign(&msg_bytes);

    Ok(Json(Resolution {
        market_id,
        winning_outcome: request.winning_outcome,
        final_probabilities,
        timestamp_ms,
        signature: signature.to_bytes().to_vec(),
    }))
}

/// Internal function to process an encrypted trade
pub async fn process_encrypted_trade(
    state: Arc<AppState>,
    market_id: String,
    encrypted_data: Vec<u8>,
    encryption_id: Vec<u8>,
    sender: String,
    _payment_amount: u64,
) -> anyhow::Result<StateUpdate> {
    // Get market state
    let mut markets = state.markets.write().await;

    let market_state = markets.get_mut(&market_id)
        .ok_or_else(|| anyhow::anyhow!("Market not found"))?;

    // Request derived keys from SEAL
    // In production, we'd pass the actual attestation document
    let attestation = b"mock_attestation"; // Placeholder

    let derived_keys = state.seal_client.request_derived_keys(
        &market_state.config.seal_key_servers,
        &encryption_id,
        attestation,
        &market_id,
        "", // package_id would come from config
        market_state.config.seal_threshold,
    ).await?;

    // Decrypt trade
    let trade = state.seal_client.decrypt_trade(&encrypted_data, &derived_keys)?;

    tracing::info!(
        "Decrypted trade: market={}, outcome={}, amount={}",
        market_id,
        trade.outcome_index,
        trade.amount
    );

    // Process trade
    let (cost, new_probabilities) = market_state.process_trade(&sender, &trade)?;

    // Get next nonce
    let nonce = market_state.next_nonce();

    // Create state update payload
    let market_id_bytes = hex::decode(&market_id.replace("0x", ""))?;
    let mut market_id_arr = [0u8; 32];
    market_id_arr.copy_from_slice(&market_id_bytes[..32.min(market_id_bytes.len())]);

    let payload = StateUpdatePayload {
        market_id: market_id_arr,
        outcome_probabilities: new_probabilities.clone(),
        volume_delta: cost,
        trade_count_delta: 1,
        nonce,
    };

    let timestamp_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64;

    let intent_msg = IntentMessage {
        intent: INTENT_STATE_UPDATE,
        timestamp_ms,
        payload,
    };

    // Serialize and sign
    let msg_bytes = bcs::to_bytes(&intent_msg)?;
    let signature = state.signing_key.sign(&msg_bytes);

    Ok(StateUpdate {
        market_id,
        outcome_probabilities: new_probabilities,
        volume_delta: cost,
        trade_count_delta: 1,
        nonce,
        timestamp_ms,
        signature: signature.to_bytes().to_vec(),
    })
}
