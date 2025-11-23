use anyhow::{Context, Result};
use tracing::info;

/// Sui client wrapper for submitting resolutions
pub struct SuiClient {
    rpc_url: String,
    client: reqwest::Client,
}

impl SuiClient {
    pub fn new(rpc_url: &str) -> Result<Self> {
        Ok(Self {
            rpc_url: rpc_url.to_string(),
            client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()?,
        })
    }

    /// Submit a resolution transaction to Sui
    /// Note: In production, the enclave signs the resolution data,
    /// and a separate service (parent EC2 or external) submits the transaction
    pub async fn submit_resolution(
        &self,
        market_id: &str,
        outcome: bool,
        confidence: f64,
        attestation_doc: &[u8],
        signature: &[u8],
    ) -> Result<String> {
        info!(
            "📤 Submitting resolution for market {} to Sui",
            market_id
        );

        // In the Nautilus model, the enclave returns signed data
        // The parent EC2 or client actually submits the transaction
        // This is a placeholder showing the data structure

        let resolution_data = serde_json::json!({
            "market_id": market_id,
            "outcome": outcome,
            "confidence": confidence,
            "attestation_document": base64::encode(attestation_doc),
            "signature": base64::encode(signature),
        });

        info!("Resolution data prepared: {}", resolution_data);

        // TODO: Implement actual Sui transaction submission
        // This would use sui-sdk to:
        // 1. Build a Move call to resolve_market_with_attestation
        // 2. Include attestation_doc and signature as arguments
        // 3. Sign and submit the transaction
        // 4. Return transaction digest

        Ok("PLACEHOLDER_TX_DIGEST".to_string())
    }

    /// Health check for Sui RPC connectivity
    pub async fn check_health(&self) -> Result<()> {
        // Simple RPC health check
        let response = self
            .client
            .post(&self.rpc_url)
            .json(&serde_json::json!({
                "jsonrpc": "2.0",
                "id": 1,
                "method": "sui_getChainIdentifier",
                "params": []
            }))
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await?;

        if response.status().is_success() {
            Ok(())
        } else {
            anyhow::bail!("Sui RPC health check failed: {}", response.status())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sui_client_creation() {
        let client = SuiClient::new("https://fullnode.testnet.sui.io:443");
        assert!(client.is_ok());
    }
}
