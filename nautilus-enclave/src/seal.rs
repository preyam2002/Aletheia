//! SEAL client for requesting derived keys and decrypting trades
//!
//! The TEE requests derived keys from SEAL key servers by proving its attestation.
//! SEAL key servers verify on-chain that the TEE is authorized (via seal_approve).

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::types::DecryptedTrade;

/// SEAL client for interacting with key servers
pub struct SealClient {
    http_client: reqwest::Client,
}

/// Request to SEAL key server for derived keys
#[derive(Debug, Serialize)]
pub struct DerivedKeyRequest {
    pub encryption_id: String,
    pub attestation: String,  // TEE attestation document
    pub market_id: String,
    pub package_id: String,
}

/// Response from SEAL key server
#[derive(Debug, Deserialize)]
pub struct DerivedKeyResponse {
    pub derived_key: Vec<u8>,
    pub server_id: String,
}

/// Encrypted object structure (matches frontend)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedObject {
    pub ciphertext: Vec<u8>,
    pub nonce: Vec<u8>,
    pub aad: Vec<u8>,
}

impl SealClient {
    pub fn new() -> Self {
        Self {
            http_client: reqwest::Client::new(),
        }
    }

    /// Request derived keys from SEAL key servers
    /// TEE proves its identity via attestation document
    pub async fn request_derived_keys(
        &self,
        key_servers: &[String],
        encryption_id: &[u8],
        attestation: &[u8],
        market_id: &str,
        package_id: &str,
        threshold: u8,
    ) -> Result<Vec<Vec<u8>>> {
        let mut derived_keys = Vec::new();
        let mut successful = 0u8;

        for server in key_servers {
            if successful >= threshold {
                break;
            }

            match self.request_single_key(
                server,
                encryption_id,
                attestation,
                market_id,
                package_id,
            ).await {
                Ok(key) => {
                    derived_keys.push(key);
                    successful += 1;
                    tracing::debug!("Got derived key from {}", server);
                }
                Err(e) => {
                    tracing::warn!("Failed to get key from {}: {}", server, e);
                }
            }
        }

        if successful < threshold {
            anyhow::bail!(
                "Failed to get threshold keys: got {}, need {}",
                successful,
                threshold
            );
        }

        Ok(derived_keys)
    }

    /// Request a single derived key from one server
    async fn request_single_key(
        &self,
        server: &str,
        encryption_id: &[u8],
        attestation: &[u8],
        market_id: &str,
        package_id: &str,
    ) -> Result<Vec<u8>> {
        let request = DerivedKeyRequest {
            encryption_id: hex::encode(encryption_id),
            attestation: hex::encode(attestation),
            market_id: market_id.to_string(),
            package_id: package_id.to_string(),
        };

        let response = self.http_client
            .post(&format!("{}/derive-key", server))
            .json(&request)
            .send()
            .await?;

        if !response.status().is_success() {
            let error = response.text().await?;
            anyhow::bail!("Key server error: {}", error);
        }

        let key_response: DerivedKeyResponse = response.json().await?;
        Ok(key_response.derived_key)
    }

    /// Decrypt encrypted trade data using derived keys
    /// This performs AES-256-GCM decryption with threshold key reconstruction
    pub fn decrypt_trade(
        &self,
        encrypted_data: &[u8],
        derived_keys: &[Vec<u8>],
    ) -> Result<DecryptedTrade> {
        // Parse encrypted object
        // Format: [ciphertext_len (4 bytes), ciphertext, nonce (12 bytes), aad_len (4 bytes), aad]
        // For simplicity, assuming the encrypted_data is the raw ciphertext for now

        // In production, this would:
        // 1. Reconstruct the symmetric key from BLS12-381 threshold shares
        // 2. Perform AES-256-GCM decryption
        // 3. Parse the plaintext

        // For MVP, we'll implement a simplified version
        let decrypted = self.aes_gcm_decrypt(encrypted_data, derived_keys)?;

        // Parse decrypted data: [outcome_index (1 byte), amount (8 bytes LE)]
        if decrypted.len() < 9 {
            anyhow::bail!("Decrypted data too short");
        }

        let outcome_index = decrypted[0];
        let amount = u64::from_le_bytes(
            decrypted[1..9].try_into()
                .map_err(|_| anyhow::anyhow!("Invalid amount bytes"))?
        );

        Ok(DecryptedTrade {
            outcome_index,
            amount,
        })
    }

    /// AES-GCM decryption with reconstructed key
    /// In production, use proper BLS12-381 threshold key reconstruction
    fn aes_gcm_decrypt(
        &self,
        encrypted_data: &[u8],
        derived_keys: &[Vec<u8>],
    ) -> Result<Vec<u8>> {
        // TODO: Implement proper BLS12-381 threshold decryption
        // For now, this is a placeholder

        // In production:
        // 1. Combine threshold BLS12-381 key shares
        // 2. Derive AES key from combined BLS point
        // 3. Perform AES-256-GCM decryption

        // Placeholder: assume encrypted_data is actually plaintext for testing
        // This should be replaced with actual SEAL decryption
        if encrypted_data.len() >= 9 {
            Ok(encrypted_data.to_vec())
        } else {
            anyhow::bail!("Invalid encrypted data")
        }
    }
}

impl Default for SealClient {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_trade_data() {
        let client = SealClient::new();

        // Create test data: outcome=0, amount=100_000_000
        let mut data = vec![0u8]; // outcome_index
        data.extend_from_slice(&100_000_000u64.to_le_bytes());

        let trade = client.decrypt_trade(&data, &[]).unwrap();
        assert_eq!(trade.outcome_index, 0);
        assert_eq!(trade.amount, 100_000_000);
    }
}
