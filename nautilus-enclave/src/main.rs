//! Aletheia Private Market Enclave
//!
//! Nautilus TEE server for privacy-preserving prediction markets.
//! Handles:
//! - Trade decryption via SEAL
//! - LMSR pricing execution
//! - Position tracking
//! - Market resolution (oracle)
//! - Signed state updates
//! - AWS Nitro attestation

mod attestation;
mod handlers;
mod lmsr;
mod market;
mod seal;
mod sui_client;
mod types;

use std::sync::Arc;
use axum::{
    routing::{get, post},
    Router,
};
use tokio::sync::RwLock;
use tower_http::cors::{Any, CorsLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::market::MarketState;
use crate::sui_client::SuiEventListener;

/// Application state shared across handlers
pub struct AppState {
    /// Ed25519 signing key (generated inside TEE)
    pub signing_key: ed25519_dalek::SigningKey,
    /// Market states (position tracking, etc.)
    pub markets: RwLock<std::collections::HashMap<String, MarketState>>,
    /// Sui client for submitting transactions
    pub sui_client: sui_client::EnclaveClient,
    /// SEAL client for key derivation
    pub seal_client: seal::SealClient,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Initialize logging
    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::new(
            std::env::var("RUST_LOG").unwrap_or_else(|_| "info".into()),
        ))
        .with(tracing_subscriber::fmt::layer())
        .init();

    tracing::info!("Starting Aletheia Private Market Enclave");

    // Load configuration
    dotenvy::dotenv().ok();
    let sui_rpc = std::env::var("SUI_RPC_URL")
        .unwrap_or_else(|_| "https://fullnode.testnet.sui.io:443".to_string());
    let package_id = std::env::var("PACKAGE_ID")
        .expect("PACKAGE_ID must be set");

    // Generate signing key inside TEE
    // In production, this would be derived from SEAL for persistence
    let signing_key = ed25519_dalek::SigningKey::generate(&mut rand::thread_rng());
    let public_key = signing_key.verifying_key();

    tracing::info!(
        "Enclave public key: {}",
        hex::encode(public_key.as_bytes())
    );

    // Initialize clients
    let sui_client = sui_client::EnclaveClient::new(&sui_rpc, &package_id).await?;
    let seal_client = seal::SealClient::new(&sui_rpc, &package_id);

    // Create shared state
    let state = Arc::new(AppState {
        signing_key,
        markets: RwLock::new(std::collections::HashMap::new()),
        sui_client,
        seal_client,
    });

    // Start event listener in background
    let listener_state = state.clone();
    tokio::spawn(async move {
        if let Err(e) = start_event_listener(listener_state).await {
            tracing::error!("Event listener error: {}", e);
        }
    });

    // Build router
    let app = Router::new()
        // Health check
        .route("/health", get(handlers::health_check))
        // Attestation endpoint (for registration)
        .route("/attestation", get(handlers::get_attestation))
        // Get enclave public key
        .route("/public_key", get(handlers::get_public_key))
        // Request claim signature
        .route("/claim/:market_id/:user", get(handlers::request_claim))
        // Get user position (for UI display)
        .route("/position/:market_id/:user", get(handlers::get_position))
        // Manual trigger for testing
        .route("/process_trade", post(handlers::process_trade_manual))
        // Resolve market (oracle)
        .route("/resolve/:market_id", post(handlers::resolve_market))
        .layer(CorsLayer::new().allow_origin(Any))
        .with_state(state);

    // Start server
    let addr = "0.0.0.0:3001";
    tracing::info!("Listening on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

/// Start listening for encrypted trade events from Sui
async fn start_event_listener(state: Arc<AppState>) -> anyhow::Result<()> {
    tracing::info!("Starting Sui event listener");

    let mut listener = SuiEventListener::new(state.clone()).await?;
    listener.start().await
}
