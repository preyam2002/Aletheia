use anyhow::Result;
use reqwest::Client;

/// Simple Sui RPC client for health checks
pub struct SuiClient {
    client: Client,
    rpc_url: String,
}

impl SuiClient {
    pub fn new(rpc_url: &str) -> Result<Self> {
        Ok(Self {
            client: Client::builder()
                .timeout(std::time::Duration::from_secs(10))
                .build()
                .expect("Failed to create HTTP client"),
            rpc_url: rpc_url.to_string(),
        })
    }

    /// Health check for Sui RPC connectivity
    pub async fn check_health(&self) -> Result<()> {
        // Simple RPC call to check connectivity
        let response = self
            .client
            .post(&self.rpc_url)
            .json(&serde_json::json!({
                "jsonrpc": "2.0",
                "id": 1,
                "method": "sui_getChainIdentifier",
                "params": []
            }))
            .send()
            .await?;

        if response.status().is_success() {
            Ok(())
        } else {
            anyhow::bail!("Sui RPC health check failed: {}", response.status())
        }
    }
}

