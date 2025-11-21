//! Sui blockchain client for event listening and transaction submission

use std::sync::Arc;
use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::handlers::process_encrypted_trade;
use crate::market::MarketState;
use crate::types::{EncryptedTradeEvent, MarketConfig, StateUpdate};
use crate::AppState;

/// Client for interacting with Sui blockchain
pub struct EnclaveClient {
    rpc_url: String,
    package_id: String,
    http_client: reqwest::Client,
}

impl EnclaveClient {
    pub async fn new(rpc_url: &str, package_id: &str) -> Result<Self> {
        Ok(Self {
            rpc_url: rpc_url.to_string(),
            package_id: package_id.to_string(),
            http_client: reqwest::Client::new(),
        })
    }

    /// Submit state update transaction to chain
    pub async fn submit_state_update(&self, update: &StateUpdate) -> Result<String> {
        // In production, this would:
        // 1. Build a transaction calling update_market_state
        // 2. Sign with enclave key (or use sponsored tx)
        // 3. Submit to Sui

        tracing::info!(
            "Submitting state update: market={}, nonce={}, probs={:?}",
            update.market_id,
            update.nonce,
            update.outcome_probabilities
        );

        // Placeholder - return mock tx digest
        Ok(format!("0x{}", hex::encode(&update.signature[..16])))
    }

    /// Get package ID
    pub fn package_id(&self) -> &str {
        &self.package_id
    }
}

/// Event listener for encrypted trade events
pub struct SuiEventListener {
    state: Arc<AppState>,
    last_cursor: Option<String>,
}

impl SuiEventListener {
    pub async fn new(state: Arc<AppState>) -> Result<Self> {
        Ok(Self {
            state,
            last_cursor: None,
        })
    }

    /// Start listening for events
    pub async fn start(&mut self) -> Result<()> {
        tracing::info!("Starting event listener");

        loop {
            match self.poll_events().await {
                Ok(events) => {
                    for event in events {
                        if let Err(e) = self.handle_event(event).await {
                            tracing::error!("Error handling event: {}", e);
                        }
                    }
                }
                Err(e) => {
                    tracing::error!("Error polling events: {}", e);
                }
            }

            // Poll interval
            tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
        }
    }

    /// Poll for new events
    async fn poll_events(&mut self) -> Result<Vec<ChainEvent>> {
        // In production, this would:
        // 1. Call sui_queryEvents with filter for EncryptedTradeSubmitted
        // 2. Track cursor for pagination
        // 3. Parse and return events

        // Placeholder - return empty
        Ok(vec![])
    }

    /// Handle a chain event
    async fn handle_event(&self, event: ChainEvent) -> Result<()> {
        match event {
            ChainEvent::PrivateMarketCreated(config) => {
                self.handle_market_created(config).await
            }
            ChainEvent::EncryptedTradeSubmitted(trade) => {
                self.handle_encrypted_trade(trade).await
            }
        }
    }

    /// Handle market created event
    async fn handle_market_created(&self, config: MarketConfig) -> Result<()> {
        tracing::info!("New market created: {}", config.market_id);

        let market_state = MarketState::new(config.clone());

        let mut markets = self.state.markets.write().await;
        markets.insert(config.market_id.clone(), market_state);

        Ok(())
    }

    /// Handle encrypted trade submission
    async fn handle_encrypted_trade(&self, event: EncryptedTradeEvent) -> Result<()> {
        tracing::info!(
            "Processing encrypted trade: market={}, sender={}",
            event.market_id,
            event.sender
        );

        // Process the trade
        let state_update = process_encrypted_trade(
            self.state.clone(),
            event.market_id.clone(),
            event.encrypted_data,
            event.encryption_id,
            event.sender,
            event.payment_amount,
        ).await?;

        // Submit state update to chain
        let tx_digest = self.state.sui_client
            .submit_state_update(&state_update)
            .await?;

        tracing::info!(
            "State update submitted: market={}, tx={}",
            event.market_id,
            tx_digest
        );

        Ok(())
    }
}

/// Chain events we listen for
#[derive(Debug)]
pub enum ChainEvent {
    PrivateMarketCreated(MarketConfig),
    EncryptedTradeSubmitted(EncryptedTradeEvent),
}

/// JSON-RPC request structure
#[derive(Serialize)]
struct JsonRpcRequest {
    jsonrpc: String,
    id: u64,
    method: String,
    params: Vec<serde_json::Value>,
}

/// JSON-RPC response structure
#[derive(Deserialize)]
struct JsonRpcResponse<T> {
    result: Option<T>,
    error: Option<JsonRpcError>,
}

#[derive(Deserialize)]
struct JsonRpcError {
    code: i64,
    message: String,
}

/// Event query result
#[derive(Deserialize)]
struct EventPage {
    data: Vec<SuiEvent>,
    next_cursor: Option<String>,
}

/// Sui event structure
#[derive(Deserialize)]
struct SuiEvent {
    #[serde(rename = "type")]
    event_type: String,
    parsed_json: serde_json::Value,
    timestamp_ms: Option<String>,
}
