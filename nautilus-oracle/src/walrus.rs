use anyhow::{Context, Result};
use reqwest::Client;
use tracing::{debug, info};

/// Walrus client for decentralized blob storage
pub struct WalrusClient {
    client: Client,
    aggregator_url: String,
}

impl WalrusClient {
    pub fn new(aggregator_url: &str) -> Self {
        Self {
            client: Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .expect("Failed to create HTTP client"),
            aggregator_url: aggregator_url.to_string(),
        }
    }

    /// Retrieve blob from Walrus by blob ID
    pub async fn retrieve(&self, blob_id: &str) -> Result<String> {
        info!("📦 Retrieving blob from Walrus: {}", blob_id);

        let url = format!("{}/v1/{}", self.aggregator_url, blob_id);
        debug!("Fetching from URL: {}", url);

        let response = self
            .client
            .get(&url)
            .send()
            .await
            .context("Failed to send request to Walrus")?;

        if !response.status().is_success() {
            anyhow::bail!(
                "Walrus returned error status: {}",
                response.status()
            );
        }

        let blob = response
            .text()
            .await
            .context("Failed to read response body")?;

        info!("✅ Retrieved {} bytes from Walrus", blob.len());

        Ok(blob)
    }

    /// Retrieve raw bytes blob from Walrus by blob ID
    pub async fn retrieve_bytes(&self, blob_id: &str) -> Result<Vec<u8>> {
        info!("📦 Retrieving bytes blob from Walrus: {}", blob_id);

        let url = format!("{}/v1/{}", self.aggregator_url, blob_id);
        debug!("Fetching from URL: {}", url);

        let response = self
            .client
            .get(&url)
            .send()
            .await
            .context("Failed to send request to Walrus")?;

        if !response.status().is_success() {
            anyhow::bail!(
                "Walrus returned error status: {}",
                response.status()
            );
        }

        let bytes = response
            .bytes()
            .await
            .context("Failed to read response body")?;

        info!("✅ Retrieved {} bytes from Walrus", bytes.len());

        Ok(bytes.to_vec())
    }

    /// Health check for Walrus connectivity
    pub async fn check_health(&self) -> Result<()> {
        // Try to fetch a known system blob or just check endpoint availability
        let url = format!("{}/v1/", self.aggregator_url);
        let response = self
            .client
            .get(&url)
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await?;

        if response.status().is_success() || response.status().as_u16() == 404 {
            // 404 is acceptable for root endpoint
            Ok(())
        } else {
            anyhow::bail!("Walrus health check failed: {}", response.status())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_walrus_client_creation() {
        let client = WalrusClient::new("https://aggregator.walrus-testnet.walrus.space");
        assert!(!client.aggregator_url.is_empty());
    }
}
