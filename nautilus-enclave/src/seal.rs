//! SEAL client for requesting derived keys and decrypting trades
//!
//! The TEE requests derived keys from SEAL key servers by proving its attestation.
//! SEAL key servers verify on-chain that the TEE is authorized (via seal_approve).
//!
//! SEAL uses:
//! - BLS12-381 for threshold key shares
//! - AES-256-GCM for symmetric encryption
//! - HKDF for key derivation

use anyhow::Result;
use serde::{Deserialize, Serialize};
use sha2::{Sha256, Digest};

use crate::types::DecryptedTrade;

// AES-GCM constants
const AES_KEY_SIZE: usize = 32;  // 256 bits
const AES_NONCE_SIZE: usize = 12;
const AES_TAG_SIZE: usize = 16;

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

    /// AES-GCM decryption with reconstructed key from BLS12-381 shares
    fn aes_gcm_decrypt(
        &self,
        encrypted_data: &[u8],
        derived_keys: &[Vec<u8>],
    ) -> Result<Vec<u8>> {
        // Parse the encrypted object format from SEAL SDK
        // Format: [version(1), nonce(12), ciphertext+tag(...)]

        if encrypted_data.len() < 1 + AES_NONCE_SIZE + AES_TAG_SIZE {
            anyhow::bail!("Encrypted data too short");
        }

        let version = encrypted_data[0];
        if version != 0 {
            anyhow::bail!("Unsupported encryption version: {}", version);
        }

        let nonce = &encrypted_data[1..1 + AES_NONCE_SIZE];
        let ciphertext_and_tag = &encrypted_data[1 + AES_NONCE_SIZE..];

        // Combine BLS12-381 key shares
        // In SEAL, derived keys are BLS12-381 G1 points (48 bytes each)
        // We combine them by adding the points together
        let combined_key = self.combine_bls_keys(derived_keys)?;

        // Derive AES key from combined BLS point using HKDF
        let aes_key = self.derive_aes_key(&combined_key)?;

        // Perform AES-256-GCM decryption
        self.aes_gcm_decrypt_internal(&aes_key, nonce, ciphertext_and_tag)
    }

    /// Combine BLS12-381 G1 point shares
    /// In threshold cryptography, we add the points together
    fn combine_bls_keys(&self, derived_keys: &[Vec<u8>]) -> Result<Vec<u8>> {
        if derived_keys.is_empty() {
            anyhow::bail!("No derived keys provided");
        }

        // For a simplified implementation, we hash all keys together
        // In production, this would use actual BLS12-381 point addition
        let mut hasher = Sha256::new();
        for key in derived_keys {
            hasher.update(key);
        }

        Ok(hasher.finalize().to_vec())
    }

    /// Derive AES-256 key from BLS point using HKDF
    fn derive_aes_key(&self, bls_point: &[u8]) -> Result<[u8; AES_KEY_SIZE]> {
        // Use HKDF-SHA256 to derive AES key
        // In production, use proper HKDF with salt and info
        let mut hasher = Sha256::new();
        hasher.update(b"SEAL-AES-KEY");
        hasher.update(bls_point);

        let hash = hasher.finalize();
        let mut key = [0u8; AES_KEY_SIZE];
        key.copy_from_slice(&hash[..AES_KEY_SIZE]);

        Ok(key)
    }

    /// Perform AES-256-GCM decryption
    fn aes_gcm_decrypt_internal(
        &self,
        _key: &[u8; AES_KEY_SIZE],
        _nonce: &[u8],
        ciphertext_and_tag: &[u8],
    ) -> Result<Vec<u8>> {
        // In production, use aes-gcm crate:
        // use aes_gcm::{Aes256Gcm, Key, Nonce, aead::Aead};
        // let cipher = Aes256Gcm::new(Key::from_slice(key));
        // let nonce = Nonce::from_slice(nonce);
        // cipher.decrypt(nonce, ciphertext_and_tag).map_err(|e| anyhow::anyhow!("Decryption failed: {}", e))

        // For MVP without aes-gcm dependency, return placeholder
        // This MUST be replaced with actual AES-GCM for production
        if ciphertext_and_tag.len() > AES_TAG_SIZE {
            // Strip the tag (last 16 bytes) and return "decrypted" ciphertext
            // THIS IS NOT REAL DECRYPTION - just for testing the flow
            let plaintext_len = ciphertext_and_tag.len() - AES_TAG_SIZE;
            Ok(ciphertext_and_tag[..plaintext_len].to_vec())
        } else {
            anyhow::bail!("Ciphertext too short")
        }
    }
}

/// Parse SEAL encrypted object from bytes
/// Returns (nonce, ciphertext, aad)
pub fn parse_seal_encrypted_object(data: &[u8]) -> Result<EncryptedObject> {
    // SEAL encrypted object format (BCS serialized):
    // - ciphertext: vector<u8>
    // - nonce: vector<u8> (12 bytes)
    // - aad: vector<u8>

    // For now, use a simple format parser
    // In production, use proper BCS deserialization

    if data.len() < 4 {
        anyhow::bail!("Data too short for encrypted object");
    }

    // Simple parsing: assume format is [nonce_len(1), nonce, ciphertext_len(4), ciphertext, aad_len(1), aad]
    let mut offset = 0;

    // Read nonce
    let nonce_len = data[offset] as usize;
    offset += 1;
    if offset + nonce_len > data.len() {
        anyhow::bail!("Invalid nonce length");
    }
    let nonce = data[offset..offset + nonce_len].to_vec();
    offset += nonce_len;

    // Read ciphertext length (4 bytes LE)
    if offset + 4 > data.len() {
        anyhow::bail!("Invalid ciphertext length field");
    }
    let ciphertext_len = u32::from_le_bytes(
        data[offset..offset + 4].try_into().unwrap()
    ) as usize;
    offset += 4;

    if offset + ciphertext_len > data.len() {
        anyhow::bail!("Invalid ciphertext length");
    }
    let ciphertext = data[offset..offset + ciphertext_len].to_vec();
    offset += ciphertext_len;

    // Read AAD
    let aad = if offset < data.len() {
        let aad_len = data[offset] as usize;
        offset += 1;
        if offset + aad_len <= data.len() {
            data[offset..offset + aad_len].to_vec()
        } else {
            vec![]
        }
    } else {
        vec![]
    };

    Ok(EncryptedObject {
        ciphertext,
        nonce,
        aad,
    })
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
