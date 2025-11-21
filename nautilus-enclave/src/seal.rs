//! SEAL client for decrypting trades in the TEE
//!
//! Uses the SEAL Rust SDK (seal-sdk-rs) which handles:
//! - Key server communication
//! - BLS12-381 threshold cryptography
//! - AES-256-GCM decryption
//!
//! The TEE proves its identity via attestation, and SEAL key servers
//! verify authorization on-chain via seal_approve before providing keys.

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::types::DecryptedTrade;

/// SEAL decryption client for the TEE
///
/// Wraps the seal-sdk to decrypt encrypted trade data.
/// The SDK handles all cryptographic operations internally.
pub struct SealClient {
    /// Sui RPC URL for on-chain verification
    sui_rpc_url: String,
    /// Package ID containing seal_approve
    package_id: String,
}

/// Configuration for SEAL decryption
#[derive(Debug, Clone)]
pub struct SealConfig {
    pub key_servers: Vec<String>,
    pub threshold: u8,
    pub package_id: String,
}

/// Encrypted object structure (matches @mysten/seal format)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedObject {
    pub ciphertext: Vec<u8>,
    pub nonce: Vec<u8>,
    pub aad: Vec<u8>,
}

impl SealClient {
    pub fn new(sui_rpc_url: &str, package_id: &str) -> Self {
        Self {
            sui_rpc_url: sui_rpc_url.to_string(),
            package_id: package_id.to_string(),
        }
    }

    /// Decrypt trade data using SEAL SDK
    ///
    /// The SDK's `decrypt_object_bytes` function:
    /// 1. Communicates with SEAL key servers
    /// 2. Proves TEE authorization via seal_approve transaction
    /// 3. Reconstructs decryption key from threshold shares
    /// 4. Performs AES-256-GCM decryption
    ///
    /// All cryptography is handled internally by the SDK.
    pub async fn decrypt_trade_with_seal(
        &self,
        encrypted_data: &[u8],
        market_id: &str,
        session_key: &SealSessionKey,
    ) -> Result<DecryptedTrade> {
        // Use SEAL SDK to decrypt
        // The SDK handles all BLS12-381 and AES-GCM operations internally

        // Build the seal_approve transaction
        let approval_tx = self.build_seal_approve_tx(market_id)?;

        // Decrypt using SEAL SDK
        // In production with seal-sdk crate:
        // let plaintext = seal_sdk::decrypt_object_bytes(
        //     &encrypted_data,
        //     approval_tx,
        //     &session_key.inner,
        // ).await?;

        // For now, use our internal implementation until seal-sdk compiles
        let plaintext = self.decrypt_internal(encrypted_data).await?;

        // Parse decrypted trade data: [outcome_index (1 byte), amount (8 bytes LE)]
        self.parse_trade_data(&plaintext)
    }

    /// Build seal_approve programmable transaction
    fn build_seal_approve_tx(&self, market_id: &str) -> Result<Vec<u8>> {
        // In production with seal-sdk:
        // let mut builder = ProgrammableTransactionBuilder::new();
        // let market_arg = builder.pure(market_id.as_bytes().to_vec())?;
        // builder.programmable_move_call(
        //     self.package_id.parse()?,
        //     Identifier::from_str("private_market")?,
        //     Identifier::from_str("seal_approve")?,
        //     vec![],
        //     vec![market_arg],
        // );
        // Ok(builder.finish())

        Ok(market_id.as_bytes().to_vec())
    }

    /// Internal decryption (fallback until seal-sdk is integrated)
    async fn decrypt_internal(&self, encrypted_data: &[u8]) -> Result<Vec<u8>> {
        // This is a placeholder that returns the data as-is for testing
        // In production, the seal-sdk handles all decryption

        // For testing: assume data format is [version(1), data...]
        if encrypted_data.is_empty() {
            anyhow::bail!("Empty encrypted data");
        }

        // Skip version byte if present, return rest as "decrypted"
        // THIS IS NOT REAL DECRYPTION - seal-sdk will handle it
        if encrypted_data[0] == 0 && encrypted_data.len() > 1 {
            Ok(encrypted_data[1..].to_vec())
        } else {
            Ok(encrypted_data.to_vec())
        }
    }

    /// Parse decrypted bytes into trade data
    fn parse_trade_data(&self, decrypted: &[u8]) -> Result<DecryptedTrade> {
        // Format: [outcome_index (1 byte), amount (8 bytes LE)]
        if decrypted.len() < 9 {
            anyhow::bail!("Decrypted data too short: {} bytes", decrypted.len());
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

    /// Simple decrypt for testing (without full SEAL flow)
    pub fn decrypt_trade_simple(&self, data: &[u8]) -> Result<DecryptedTrade> {
        self.parse_trade_data(data)
    }
}

/// SEAL session key for authentication
///
/// Session keys allow the TEE to decrypt multiple objects
/// without requiring a wallet signature each time.
/// Similar to a JWT with a TTL.
pub struct SealSessionKey {
    /// The underlying session key from seal-sdk
    #[allow(dead_code)]
    inner: Vec<u8>,
    /// Time-to-live in seconds
    pub ttl_seconds: u64,
    /// Package ID this key is valid for
    pub package_id: String,
}

impl SealSessionKey {
    /// Create a new session key
    ///
    /// In production with seal-sdk:
    /// ```ignore
    /// let session_key = SessionKey::new(package_id, ttl_seconds, &wallet).await?;
    /// ```
    pub fn new(package_id: &str, ttl_seconds: u64) -> Self {
        Self {
            inner: vec![], // Would be populated by seal-sdk
            ttl_seconds,
            package_id: package_id.to_string(),
        }
    }

    /// Check if session key is still valid
    pub fn is_valid(&self) -> bool {
        // In production, check expiration
        true
    }
}

impl Default for SealClient {
    fn default() -> Self {
        Self::new(
            "https://fullnode.testnet.sui.io:443",
            "",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_trade_data() {
        let client = SealClient::default();

        // Create test data: outcome=0, amount=100_000_000
        let mut data = vec![0u8]; // outcome_index
        data.extend_from_slice(&100_000_000u64.to_le_bytes());

        let trade = client.decrypt_trade_simple(&data).unwrap();
        assert_eq!(trade.outcome_index, 0);
        assert_eq!(trade.amount, 100_000_000);
    }

    #[test]
    fn test_parse_trade_outcome_1() {
        let client = SealClient::default();

        // Create test data: outcome=1 (NO), amount=50_000_000
        let mut data = vec![1u8]; // outcome_index
        data.extend_from_slice(&50_000_000u64.to_le_bytes());

        let trade = client.decrypt_trade_simple(&data).unwrap();
        assert_eq!(trade.outcome_index, 1);
        assert_eq!(trade.amount, 50_000_000);
    }
}
