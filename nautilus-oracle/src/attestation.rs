use anyhow::{Context, Result};
use aws_nitro_enclaves_nsm_api::{api::Request, driver};
use ring::signature::KeyPair;
use serde_cbor;
use tracing::{debug, info};

use crate::types::{AppState, AttestationDocument};

/// Generate an AWS Nitro Enclave attestation document
pub async fn generate_attestation(state: &AppState) -> Result<AttestationDocument> {
    info!("🔐 Generating Nitro Enclave attestation document");

    // Get NSM (Nitro Secure Module) file descriptor
    let nsm_fd = driver::nsm_init();

    // Use the persisted key pair from AppState
    let public_key = state.key_pair.public_key().as_ref().to_vec();

    debug!("Public key: {}", hex::encode(&public_key));

    // Prepare attestation request with public key
    let request = Request::Attestation {
        user_data: Some(public_key.clone().into()), // Embed public key in attestation
        nonce: Some(generate_nonce().into()),       // Random nonce for freshness
        public_key: None,                     // Let NSM generate ephemeral cert
    };

    // Request attestation from NSM
    let response = driver::nsm_process_request(nsm_fd, request);

    // Parse attestation response
    let attestation_doc = match response {
        aws_nitro_enclaves_nsm_api::api::Response::Attestation { document } => document,
        _ => anyhow::bail!("Unexpected NSM response type"),
    };

    driver::nsm_exit(nsm_fd);

    info!(
        "✅ Generated attestation document ({} bytes)",
        attestation_doc.len()
    );

    // Decode and log PCRs for debugging
    if let Ok(decoded) = verify_attestation_document(&attestation_doc) {
        info!("🔍 Enclave PCRs and Metadata: {:?}", decoded);
    } else {
        tracing::warn!("⚠️ Failed to decode attestation document for logging");
    }

    Ok(AttestationDocument {
        document: attestation_doc,
        public_key,
        timestamp: chrono::Utc::now().timestamp(),
    })
}

/// Sign a resolution result with the enclave's private key
pub async fn sign_resolution(
    state: &AppState,
    market_id: &str,
    outcome: bool,
    winning_outcome_index: Option<usize>,
    confidence: f64,
) -> Result<Vec<u8>> {
    info!("✍️  Signing resolution for market {}", market_id);

    // Use the persisted key pair from AppState
    let key_pair = &state.key_pair;

    // Create message to sign
    let message = create_resolution_message(market_id, outcome, winning_outcome_index, confidence);

    // Sign the message
    let signature = key_pair.sign(&message);

    debug!("Signature: {}", hex::encode(signature.as_ref()));

    Ok(signature.as_ref().to_vec())
}

/// Generate a random nonce for attestation freshness
fn generate_nonce() -> Vec<u8> {
    use ring::rand::{SecureRandom, SystemRandom};

    let rng = SystemRandom::new();
    let mut nonce = vec![0u8; 32];
    rng.fill(&mut nonce).expect("Failed to generate nonce");
    nonce
}

/// Create a canonical message for resolution signing
fn create_resolution_message(
    market_id: &str,
    outcome: bool,
    winning_outcome_index: Option<usize>,
    confidence: f64,
) -> Vec<u8> {
    // Create deterministic message format
    let mut message = serde_json::json!({
        "market_id": market_id,
        "outcome": outcome,
        "confidence": confidence,
        "timestamp": chrono::Utc::now().timestamp(),
    });

    // Add winning_outcome_index if present
    if let Some(index) = winning_outcome_index {
        if let Some(obj) = message.as_object_mut() {
            obj.insert("winning_outcome_index".to_string(), serde_json::json!(index));
        }
    }

    message.to_string().into_bytes()
}

/// Verify an attestation document (used for logging/debugging)
pub fn verify_attestation_document(document: &[u8]) -> Result<serde_cbor::Value> {
    // Decode CBOR document
    let decoded: serde_cbor::Value = serde_cbor::from_slice(document)
        .context("Failed to decode attestation document")?;

    // Extract PCRs and other metadata
    // Full verification requires checking AWS certificate chain
    // debug!("Decoded attestation: {:?}", decoded);

    Ok(decoded)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_nonce_generation() {
        let nonce1 = generate_nonce();
        let nonce2 = generate_nonce();

        assert_eq!(nonce1.len(), 32);
        assert_eq!(nonce2.len(), 32);
        assert_ne!(nonce1, nonce2); // Should be random
    }

    #[test]
    fn test_resolution_message_creation() {
        let msg = create_resolution_message("market_123", true, None, 0.95);
        assert!(!msg.is_empty());

        let json: serde_json::Value = serde_json::from_slice(&msg).unwrap();
        assert_eq!(json["market_id"], "market_123");
        assert_eq!(json["outcome"], true);
        assert_eq!(json["confidence"], 0.95);
    }
}
