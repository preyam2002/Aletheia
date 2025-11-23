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
    pub sui_client: crate::sui::SuiClient,
    pub key_pair: ring::signature::Ed25519KeyPair,
}

impl AppState {
    pub fn new(config: Config) -> anyhow::Result<Self> {
        // Generate or load keypair once at startup
        let rng = ring::rand::SystemRandom::new();
        let pkcs8_bytes = ring::signature::Ed25519KeyPair::generate_pkcs8(&rng)
            .map_err(|_| anyhow::anyhow!("Failed to generate Ed25519 keypair"))?;
        let key_pair = ring::signature::Ed25519KeyPair::from_pkcs8(pkcs8_bytes.as_ref())
            .map_err(|_| anyhow::anyhow!("Failed to create keypair from PKCS8"))?;

        Ok(Self {
            openai_client: crate::openai::OpenAIClient::new(&config.openai_api_key),
            walrus_client: crate::walrus::WalrusClient::new(&config.walrus_aggregator_url),
            sui_client: crate::sui::SuiClient::new(&config.sui_rpc_url)?,
            config,
            key_pair,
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
    pub outcomes: Option<Vec<String>>, // Optional list of outcomes for multi-outcome markets
}

/// Response with signed resolution and attestation
#[derive(Serialize)]
pub struct ProcessDataResponse {
    pub market_id: String,
    pub outcome: bool,
    pub winning_outcome_index: Option<usize>, // For multi-outcome markets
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
    pub winning_outcome_index: Option<usize>, // For multi-outcome markets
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

/// Structured evidence data stored in Walrus
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvidenceData {
    pub market_type: Option<String>,
    pub media_blob_id: Option<String>,
    pub metadata_blob_id: Option<String>,
    pub evidence: Option<String>, // For text-based markets
}
