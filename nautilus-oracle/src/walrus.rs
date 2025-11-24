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

        let url = format!("{}/v1/blobs/{}", self.aggregator_url, blob_id);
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

        let url = format!("{}/v1/blobs/{}", self.aggregator_url, blob_id);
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
    use mockito::{mock, server_url, Matcher};

    #[test]
    fn test_walrus_client_creation() {
        let client = WalrusClient::new("https://aggregator.walrus-testnet.walrus.space");
        assert!(!client.aggregator_url.is_empty());
    }

    #[tokio::test]
    async fn test_retrieve_success() {
        let mut server = mockito::Server::new_async().await;
        let mock = server
            .mock("GET", "/v1/test-blob-id")
            .with_status(200)
            .with_body("test data")
            .create();

        let client = WalrusClient::new(&server.url());
        let result = client.retrieve("test-blob-id").await;

        assert!(result.is_ok());
        assert_eq!(result.unwrap(), "test data");
        mock.assert();
    }

    #[tokio::test]
    async fn test_retrieve_error() {
        let mut server = mockito::Server::new_async().await;
        let mock = server
            .mock("GET", "/v1/test-blob-id")
            .with_status(404)
            .create();

        let client = WalrusClient::new(&server.url());
        let result = client.retrieve("test-blob-id").await;

        assert!(result.is_err());
        mock.assert();
    }

    #[tokio::test]
    async fn test_retrieve_bytes() {
        let mut server = mockito::Server::new_async().await;
        let test_bytes = vec![1, 2, 3, 4, 5];
        let mock = server
            .mock("GET", "/v1/test-blob-id")
            .with_status(200)
            .with_body(test_bytes.clone())
            .create();

        let client = WalrusClient::new(&server.url());
        let result = client.retrieve_bytes("test-blob-id").await;

        assert!(result.is_ok());
        assert_eq!(result.unwrap(), test_bytes);
        mock.assert();
    }

    #[tokio::test]
    async fn test_check_health_success() {
        let mut server = mockito::Server::new_async().await;
        let mock = server
            .mock("GET", "/v1/")
            .with_status(200)
            .create();

        let client = WalrusClient::new(&server.url());
        let result = client.check_health().await;

        assert!(result.is_ok());
        mock.assert();
    }

    #[tokio::test]
    async fn test_check_health_404_acceptable() {
        let mut server = mockito::Server::new_async().await;
        let mock = server
            .mock("GET", "/v1/")
            .with_status(404)
            .create();

        let client = WalrusClient::new(&server.url());
        let result = client.check_health().await;

        assert!(result.is_ok()); // 404 is acceptable
        mock.assert();
    }
}
