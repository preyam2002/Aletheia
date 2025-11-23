use serde::{Deserialize, Serialize};

/// Application configuration
#[derive(Clone)]
pub struct Config {
    pub openai_api_key: String,
    pub walrus_aggregator_url: String,
    pub sui_rpc_url: String,
    pub package_id: String,
    pub oracle_capability_id: String,
}

/// Application state shared across handlers
pub struct AppState {
    pub config: Config,
    pub openai_client: crate::openai::OpenAIClient,
    pub walrus_client: crate::walrus::WalrusClient,
    pub sui_client: crate::resolution::SuiClient,
}

impl AppState {
    pub fn new(config: Config) -> anyhow::Result<Self> {
        Ok(Self {
            openai_client: crate::openai::OpenAIClient::new(&config.openai_api_key),
            walrus_client: crate::walrus::WalrusClient::new(&config.walrus_aggregator_url),
            sui_client: crate::resolution::SuiClient::new(&config.sui_rpc_url)?,
            config,
        })
    }
}

/// Health check response
#[derive(Serialize)]
pub struct HealthCheckResponse {
    pub status: &'static str,
    pub checks: Vec<(String, bool)>,
}

/// Request to process oracle resolution
#[derive(Deserialize)]
pub struct ProcessDataRequest {
    pub market_id: String,
    pub claim: String,
    pub evidence_blob_id: String,
}

/// Response with signed resolution and attestation
#[derive(Serialize)]
pub struct ProcessDataResponse {
    pub market_id: String,
    pub outcome: bool,
    pub confidence: f64,
    pub reasoning: String,
    pub attestation_document: String,  // Base64 encoded
    pub signature: String,              // Base64 encoded
    pub timestamp: i64,
}

/// Verification result from OpenAI
#[derive(Debug, Serialize, Deserialize)]
pub struct VerificationResult {
    pub outcome: bool,
    pub confidence: f64,
    pub reasoning: String,
}

/// Attestation document with metadata
#[derive(Debug)]
pub struct AttestationDocument {
    pub document: Vec<u8>,
    pub public_key: Vec<u8>,
    pub timestamp: i64,
}
