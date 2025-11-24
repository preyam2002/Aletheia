use anyhow::Result;
use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use base64::{Engine as _, engine::general_purpose};
use std::sync::Arc;
use tracing::info;

mod attestation;
mod openai;
mod sui;
mod types;
mod walrus;

use types::{AppState, HealthCheckResponse, ProcessDataRequest, ProcessDataResponse};

#[tokio::main]
async fn main() -> Result<()> {
    // IMMEDIATE FEEDBACK: Print to stdout/stderr directly to bypass any tracing config issues
    println!("🚀 Nautilus Oracle process starting...");
    eprintln!("⚠️  Nautilus Oracle process starting (stderr)...");

    // 1. Set up panic hook to ensure we see panics
    std::panic::set_hook(Box::new(|info| {
        let msg = match info.payload().downcast_ref::<&'static str>() {
            Some(s) => *s,
            None => match info.payload().downcast_ref::<String>() {
                Some(s) => &s[..],
                None => "Box<Any>",
            },
        };
        let location = info.location().map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column())).unwrap_or_else(|| "unknown".to_string());
        eprintln!("🔥 PANIC occurred at {}: {}", location, msg);
        println!("🔥 PANIC occurred at {}: {}", location, msg);
    }));

    // 2. Wrap main logic to catch early returns/errors
    let result = async {
        // Initialize tracing
        tracing_subscriber::fmt::init();
        info!("📝 Tracing initialized");

        info!("🚀 Starting Nautilus Oracle for Aletheia...");

        // Load configuration from environment
        info!("⚙️ Loading configuration...");
        let config = match load_config() {
            Ok(c) => c,
            Err(e) => {
                eprintln!("❌ Failed to load config: {}", e);
                return Err(e);
            }
        };
        info!("✅ Configuration loaded successfully");

        // Initialize application state
        info!("🧠 Initializing application state...");
        let state = match AppState::new(config) {
            Ok(s) => Arc::new(s),
            Err(e) => {
                eprintln!("❌ Failed to initialize state: {}", e);
                return Err(e);
            }
        };
        info!("✅ Application state initialized");

        // Build router
        let app = Router::new()
            .route("/health_check", get(health_check))
            .route("/get_attestation", get(get_attestation))
            .route("/process_data", post(process_data))
            .with_state(state);

        // Start server
        let addr = "0.0.0.0:3000";
        info!("🌐 Oracle server attempting to bind to {}", addr);
        println!("🌐 Oracle server attempting to bind to {}", addr);

        let listener = match tokio::net::TcpListener::bind(addr).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("❌ Failed to bind to address {}: {}", addr, e);
                return Err(e.into());
            }
        };
        
        info!("✅ Listener bound successfully. Starting axum::serve...");
        println!("✅ Listener bound successfully. Starting axum::serve...");

        if let Err(e) = axum::serve(listener, app).await {
            eprintln!("❌ Server error: {}", e);
            return Err(e.into());
        }

        Ok(())
    }.await;

    // 3. Handle result
    match result {
        Ok(_) => {
            println!("⚠️  Main function completed successfully (unexpected for a server)");
            info!("⚠️  Main function completed successfully (unexpected for a server)");
        }
        Err(e) => {
            eprintln!("❌ Main function failed with error: {:?}", e);
            println!("❌ Main function failed with error: {:?}", e);
        }
    }

    // Server should never reach here - if it does, there's an error
    eprintln!("❌ Server exited unexpectedly");
    Err(anyhow::anyhow!("Server exited unexpectedly"))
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
            "attestation_document": general_purpose::STANDARD.encode(&attestation_doc.document),
            "public_key": general_purpose::STANDARD.encode(&attestation_doc.public_key),
            "timestamp": attestation_doc.timestamp,
        }))),
        Err(e) => {
            tracing::error!("Failed to generate attestation: {}", e);
            Err(format!("Failed to generate attestation: {}", e))
        }
    }
}

use axum::http::StatusCode;

/// Process oracle resolution request - main oracle logic
async fn process_data(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<ProcessDataRequest>,
) -> Result<Json<ProcessDataResponse>, (StatusCode, String)> {
    info!("🔍 Processing resolution request for market: {}", payload.market_id);

    // 1. Retrieve evidence from Walrus
    let evidence = state
        .walrus_client
        .retrieve(&payload.evidence_blob_id)
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to retrieve evidence: {}", e)))?;

    // Log evidence preview
    info!("📄 Retrieved Evidence (first 500 chars):\n{}", &evidence.chars().take(500).collect::<String>());

    // 2. Determine verification type based on evidence content
    let verification = if let Ok(evidence_data) = serde_json::from_str::<types::EvidenceData>(&evidence) {
        info!("🧩 Parsed evidence as structured EvidenceData");
        if evidence_data.market_type.as_deref() == Some("MEDIA_VERIFICATION") {
            info!("📷 Detected MEDIA_VERIFICATION market");
            
            let media_blob_id = evidence_data.media_blob_id
                .ok_or_else(|| (StatusCode::BAD_REQUEST, "Missing media_blob_id".to_string()))?;
            let metadata_blob_id = evidence_data.metadata_blob_id
                .ok_or_else(|| (StatusCode::BAD_REQUEST, "Missing metadata_blob_id".to_string()))?;

            let image_bytes = state.walrus_client.retrieve_bytes(&media_blob_id).await
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to retrieve media blob: {}", e)))?;
            
            let metadata = state.walrus_client.retrieve(&metadata_blob_id).await
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to retrieve metadata blob: {}", e)))?;

            let image_base64 = general_purpose::STANDARD.encode(&image_bytes);

            state.openai_client
                .verify_media_claim(&payload.claim, &image_base64, &metadata)
                .await
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to verify media claim: {}", e)))?
        } else {
            // Standard text verification (parsed as JSON but not media)
             info!("📝 Detected TEXT verification (structured evidence)");
             state.openai_client
                .verify_claim(&payload.claim, &evidence, payload.outcomes.as_ref())
                .await
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to verify claim: {}", e)))?
        }
    } else {
        // Standard text verification (raw string)
        info!("📝 Detected TEXT verification (raw string evidence)");
        state.openai_client
            .verify_claim(&payload.claim, &evidence, payload.outcomes.as_ref())
            .await
            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to verify claim: {}", e)))?
    };

    info!(
        "✅ Verification complete: outcome={}, winning_index={:?}, confidence={}",
        verification.outcome, verification.winning_outcome_index, verification.confidence
    );

    // 3. Generate attestation document for this resolution
    let attestation = attestation::generate_attestation(&state)
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to generate attestation: {}", e)))?;

    // 4. Sign the result with enclave private key
    let signature = attestation::sign_resolution(
        &state,
        &payload.market_id,
        verification.outcome,
        verification.winning_outcome_index,
        verification.confidence,
    )
    .await
    .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to sign resolution: {}", e)))?;

    // 5. Return signed result with attestation
    Ok(Json(ProcessDataResponse {
        market_id: payload.market_id.clone(),
        outcome: verification.outcome,
        winning_outcome_index: verification.winning_outcome_index,
        confidence: verification.confidence,
        reasoning: verification.reasoning,
        attestation_document: general_purpose::STANDARD.encode(&attestation.document),
        signature: general_purpose::STANDARD.encode(&signature),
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
