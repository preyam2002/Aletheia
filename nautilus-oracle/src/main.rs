use anyhow::Result;
use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use std::sync::Arc;
use tracing::info;

mod attestation;
mod openai;
mod resolution;
mod types;
mod walrus;

use types::{AppState, HealthCheckResponse, ProcessDataRequest, ProcessDataResponse};

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt::init();

    info!("🚀 Starting Nautilus Oracle for Aletheia...");

    // Load configuration from environment
    let config = load_config()?;

    // Initialize application state
    let state = Arc::new(AppState::new(config)?);

    // Build router
    let app = Router::new()
        .route("/health_check", get(health_check))
        .route("/get_attestation", get(get_attestation))
        .route("/process_data", post(process_data))
        .with_state(state);

    // Start server
    let addr = "0.0.0.0:3000";
    info!("🌐 Oracle server listening on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

/// Health check endpoint - verifies enclave can reach external APIs
async fn health_check(State(state): State<Arc<AppState>>) -> Json<HealthCheckResponse> {
    info!("📊 Health check requested");

    let mut checks = vec![];

    // Check OpenAI connectivity
    match state.openai_client.check_health().await {
        Ok(_) => checks.push(("openai".to_string(), true)),
        Err(_) => checks.push(("openai".to_string(), false)),
    }

    // Check Walrus connectivity
    match state.walrus_client.check_health().await {
        Ok(_) => checks.push(("walrus".to_string(), true)),
        Err(_) => checks.push(("walrus".to_string(), false)),
    }

    // Check Sui RPC connectivity
    match state.sui_client.check_health().await {
        Ok(_) => checks.push(("sui".to_string(), true)),
        Err(_) => checks.push(("sui".to_string(), false)),
    }

    let all_healthy = checks.iter().all(|(_, healthy)| *healthy);

    Json(HealthCheckResponse {
        status: if all_healthy { "healthy" } else { "degraded" },
        checks,
    })
}

/// Get attestation document - proves enclave identity
async fn get_attestation(State(state): State<Arc<AppState>>) -> Result<Json<serde_json::Value>, String> {
    info!("🔐 Attestation document requested");

    match attestation::generate_attestation(&state).await {
        Ok(attestation_doc) => Ok(Json(serde_json::json!({
            "attestation_document": base64::encode(&attestation_doc.document),
            "public_key": base64::encode(&attestation_doc.public_key),
            "timestamp": attestation_doc.timestamp,
        }))),
        Err(e) => {
            tracing::error!("Failed to generate attestation: {}", e);
            Err(format!("Failed to generate attestation: {}", e))
        }
    }
}

/// Process oracle resolution request - main oracle logic
async fn process_data(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<ProcessDataRequest>,
) -> Result<Json<ProcessDataResponse>, String> {
    info!("🔍 Processing resolution request for market: {}", payload.market_id);

    // 1. Retrieve evidence from Walrus
    let evidence = state
        .walrus_client
        .retrieve(&payload.evidence_blob_id)
        .await
        .map_err(|e| format!("Failed to retrieve evidence: {}", e))?;

    // 2. Verify claim with OpenAI
    let verification = state
        .openai_client
        .verify_claim(&payload.claim, &evidence)
        .await
        .map_err(|e| format!("Failed to verify claim: {}", e))?;

    info!(
        "✅ Verification complete: outcome={}, confidence={}",
        verification.outcome, verification.confidence
    );

    // 3. Generate attestation document for this resolution
    let attestation = attestation::generate_attestation(&state)
        .await
        .map_err(|e| format!("Failed to generate attestation: {}", e))?;

    // 4. Sign the result with enclave private key
    let signature = attestation::sign_resolution(
        &state,
        &payload.market_id,
        verification.outcome,
        verification.confidence,
    )
    .await
    .map_err(|e| format!("Failed to sign resolution: {}", e))?;

    // 5. Return signed result with attestation
    Ok(Json(ProcessDataResponse {
        market_id: payload.market_id.clone(),
        outcome: verification.outcome,
        confidence: verification.confidence,
        reasoning: verification.reasoning,
        attestation_document: base64::encode(&attestation.document),
        signature: base64::encode(&signature),
        timestamp: chrono::Utc::now().timestamp(),
    }))
}

fn load_config() -> Result<types::Config> {
    Ok(types::Config {
        openai_api_key: std::env::var("OPENAI_API_KEY")?,
        walrus_aggregator_url: std::env::var("WALRUS_AGGREGATOR_URL")
            .unwrap_or_else(|_| "https://aggregator.walrus-testnet.walrus.space".to_string()),
        sui_rpc_url: std::env::var("SUI_RPC_URL")
            .unwrap_or_else(|_| "https://fullnode.testnet.sui.io:443".to_string()),
        package_id: std::env::var("PACKAGE_ID")?,
        oracle_capability_id: std::env::var("ORACLE_CAP_ID")?,
    })
}
