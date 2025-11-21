//! Sui blockchain client for event listening and transaction submission

use std::sync::Arc;
use anyhow::Result;
use serde::{Deserialize, Serialize};
use serde_json::json;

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
        tracing::info!(
            "Submitting state update: market={}, nonce={}, probs={:?}",
            update.market_id,
            update.nonce,
            update.outcome_probabilities
        );

        // Build the transaction using Sui JSON-RPC
        // In production, use sui-sdk crate for proper transaction building
        let tx_bytes = self.build_state_update_tx(update).await?;

        // Execute transaction
        let response = self.execute_transaction(&tx_bytes).await?;

        Ok(response)
    }

    /// Build state update transaction bytes
    async fn build_state_update_tx(&self, update: &StateUpdate) -> Result<Vec<u8>> {
        // This would use sui_transactionBuilder_moveCall
        // For now, return placeholder
        Ok(update.signature.clone())
    }

    /// Execute a signed transaction
    async fn execute_transaction(&self, _tx_bytes: &[u8]) -> Result<String> {
        // In production:
        // POST to sui_executeTransactionBlock
        Ok(format!("0x{}", hex::encode(&[0u8; 32])))
    }

    /// Query events from chain
    pub async fn query_events(
        &self,
        event_type: &str,
        cursor: Option<&str>,
        limit: u32,
    ) -> Result<EventPage> {
        let params = json!({
            "query": {
                "MoveEventType": event_type
            },
            "cursor": cursor,
            "limit": limit,
            "descending_order": false
        });

        let request = JsonRpcRequest {
            jsonrpc: "2.0".to_string(),
            id: 1,
            method: "suix_queryEvents".to_string(),
            params: vec![params],
        };

        let response = self.http_client
            .post(&self.rpc_url)
            .json(&request)
            .send()
            .await?;

        let rpc_response: JsonRpcResponse<EventPage> = response.json().await?;

        match rpc_response.result {
            Some(page) => Ok(page),
            None => {
                let error = rpc_response.error
                    .map(|e| e.message)
                    .unwrap_or_else(|| "Unknown error".to_string());
                anyhow::bail!("RPC error: {}", error)
            }
        }
    }

    /// Get package ID
    pub fn package_id(&self) -> &str {
        &self.package_id
    }

    /// Get RPC URL
    pub fn rpc_url(&self) -> &str {
        &self.rpc_url
    }
}

/// Event listener for encrypted trade events
pub struct SuiEventListener {
    state: Arc<AppState>,
    last_cursor: Option<String>,
    poll_interval_ms: u64,
}

impl SuiEventListener {
    pub async fn new(state: Arc<AppState>) -> Result<Self> {
        Ok(Self {
            state,
            last_cursor: None,
            poll_interval_ms: 1000, // 1 second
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
            tokio::time::sleep(tokio::time::Duration::from_millis(self.poll_interval_ms)).await;
        }
    }

    /// Poll for new events
    async fn poll_events(&mut self) -> Result<Vec<ChainEvent>> {
        let package_id = self.state.sui_client.package_id();

        // Query for EncryptedTradeSubmitted events
        let trade_event_type = format!("{}::private_market::EncryptedTradeSubmitted", package_id);

        let event_page = self.state.sui_client
            .query_events(
                &trade_event_type,
                self.last_cursor.as_deref(),
                50, // batch size
            )
            .await?;

        // Update cursor for next poll
        if let Some(cursor) = &event_page.next_cursor {
            self.last_cursor = Some(cursor.clone());
        }

        // Parse events
        let mut chain_events = Vec::new();

        for sui_event in event_page.data {
            match self.parse_event(&sui_event) {
                Ok(Some(event)) => chain_events.push(event),
                Ok(None) => {} // Event type we don't handle
                Err(e) => {
                    tracing::warn!("Failed to parse event: {}", e);
                }
            }
        }

        if !chain_events.is_empty() {
            tracing::info!("Received {} new events", chain_events.len());
        }

        Ok(chain_events)
    }

    /// Parse a Sui event into our ChainEvent type
    fn parse_event(&self, event: &SuiEvent) -> Result<Option<ChainEvent>> {
        let package_id = self.state.sui_client.package_id();

        if event.event_type.contains("EncryptedTradeSubmitted") {
            let parsed: EncryptedTradeEventParsed = serde_json::from_value(
                event.parsed_json.clone()
            )?;

            return Ok(Some(ChainEvent::EncryptedTradeSubmitted(EncryptedTradeEvent {
                market_id: parsed.market_id,
                encrypted_data: hex::decode(&parsed.encrypted_data.replace("0x", ""))?,
                encryption_id: hex::decode(&parsed.encryption_id.replace("0x", ""))?,
                sender: parsed.sender,
                payment_amount: parsed.payment_amount.parse().unwrap_or(0),
                timestamp: parsed.timestamp.parse().unwrap_or(0),
            })));
        }

        if event.event_type.contains("PrivateMarketCreated") {
            let parsed: MarketCreatedEventParsed = serde_json::from_value(
                event.parsed_json.clone()
            )?;

            return Ok(Some(ChainEvent::PrivateMarketCreated(MarketConfig {
                market_id: parsed.market_id,
                outcomes: parsed.outcomes,
                outcome_count: parsed.outcome_count.parse().unwrap_or(2),
                liquidity_param: parsed.liquidity_param.parse().unwrap_or(1_000_000_000),
                close_time: parsed.close_time.parse().unwrap_or(0),
                resolve_time: parsed.resolve_time.parse().unwrap_or(0),
                seal_key_servers: vec![], // Would parse from event
                seal_public_keys: vec![],
                seal_threshold: 2,
            })));
        }

        Ok(None)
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
#[derive(Debug, Deserialize)]
pub struct SuiEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(rename = "parsedJson")]
    pub parsed_json: serde_json::Value,
    #[serde(rename = "timestampMs")]
    pub timestamp_ms: Option<String>,
    pub id: Option<EventId>,
}

#[derive(Debug, Deserialize)]
pub struct EventId {
    #[serde(rename = "txDigest")]
    pub tx_digest: String,
    #[serde(rename = "eventSeq")]
    pub event_seq: String,
}

/// Parsed EncryptedTradeSubmitted event
#[derive(Debug, Deserialize)]
struct EncryptedTradeEventParsed {
    market_id: String,
    encrypted_data: String,
    encryption_id: String,
    sender: String,
    payment_amount: String,
    timestamp: String,
}

/// Parsed PrivateMarketCreated event
#[derive(Debug, Deserialize)]
struct MarketCreatedEventParsed {
    market_id: String,
    statement: String,
    outcomes: Vec<String>,
    outcome_count: String,
    liquidity_param: String,
    close_time: String,
    resolve_time: String,
    enclave_config_id: String,
}
