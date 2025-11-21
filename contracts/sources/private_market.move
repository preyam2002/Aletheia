/// Private LMSR Market with Nautilus TEE + SEAL Integration
///
/// Architecture:
/// 1. Users encrypt trades with SEAL and submit to chain (only encrypted data visible)
/// 2. Nautilus TEE watches for encrypted trade events
/// 3. TEE requests SEAL derived keys (SEAL verifies TEE attestation via seal_approve)
/// 4. TEE decrypts, executes LMSR, tracks positions internally
/// 5. TEE signs and submits aggregate state updates to chain
/// 6. Individual trades NEVER appear on-chain in plaintext
///
/// Privacy guarantees:
/// - Trade details: Private (only TEE sees)
/// - User positions: Private (TEE tracks internally)
/// - Market probability: Public (aggregate)
/// - Total volume: Public (aggregate)
module aletheia::private_market;

use std::string::String;
use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;
use sui::ed25519;
use sui::bcs;

// ========== Error Codes ==========
const EMarketClosed: u64 = 1;
const EMarketNotResolved: u64 = 2;
const EMarketAlreadyResolved: u64 = 3;
const EInvalidTeeSignature: u64 = 4;
const EInvalidEnclave: u64 = 5;
const EInsufficientFunding: u64 = 6;
const EInvalidOutcomeCount: u64 = 7;
const EInvalidLiquidityParam: u64 = 8;
const EClaimAlreadyProcessed: u64 = 9;
const EInvalidClaimSignature: u64 = 10;
const EInsufficientBalance: u64 = 11;
const EEnclaveNotRegistered: u64 = 12;
const EInvalidPcrs: u64 = 13;

// Market parameter limits (in MIST)
const MIN_LIQUIDITY_PARAM: u64 = 1_000_000;
const MAX_LIQUIDITY_PARAM: u64 = 10_000_000_000_000;

// Intent scopes for TEE signatures
const INTENT_STATE_UPDATE: u8 = 1;
const INTENT_CLAIM_APPROVAL: u8 = 2;
const INTENT_RESOLUTION: u8 = 3;

// ========== Structs ==========

/// PCR values for enclave attestation (matches Nautilus pattern)
public struct Pcrs has copy, drop, store {
    pcr0: vector<u8>,  // Enclave image
    pcr1: vector<u8>,  // Kernel
    pcr2: vector<u8>,  // Application
}

/// Enclave configuration - stores expected PCRs and capability
public struct EnclaveConfig has key {
    id: UID,
    name: String,
    pcrs: Pcrs,
    capability_id: ID,
    version: u64,
}

/// Registered enclave instance with its public key
public struct RegisteredEnclave has key {
    id: UID,
    pk: vector<u8>,           // Ed25519 public key from TEE
    config_version: u64,
    owner: address,
}

/// Capability to manage enclave config
public struct EnclaveAdminCap has key, store {
    id: UID,
}

/// Private LMSR Market
public struct PrivateMarket has key {
    id: UID,
    // Market info
    statement: String,
    outcomes: vector<String>,
    outcome_count: u64,
    creator: address,
    created_at: u64,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,

    // LMSR parameters
    liquidity_param: u64,

    // Aggregate state (updated by TEE)
    outcome_probabilities: vector<u64>,  // Basis points (0-10000)
    total_volume: u64,
    trade_count: u64,

    // Funds
    balance: Balance<SUI>,
    initial_funding: u64,

    // TEE configuration
    enclave_config_id: ID,

    // SEAL configuration (for trade encryption)
    seal_key_servers: vector<address>,
    seal_public_keys: vector<vector<u8>>,
    seal_threshold: u8,

    // Resolution state
    is_resolved: bool,
    winning_outcome: Option<u64>,

    // Nonce for replay protection
    state_nonce: u64,

    // Processed claims (to prevent double claims)
    processed_claims: vector<address>,
}

/// Intent message wrapper (matches Nautilus pattern)
public struct IntentMessage<T: drop> has copy, drop {
    intent: u8,
    timestamp_ms: u64,
    payload: T,
}

/// Payload for state updates from TEE
public struct StateUpdatePayload has copy, drop {
    market_id: ID,
    outcome_probabilities: vector<u64>,
    volume_delta: u64,
    trade_count_delta: u64,
    nonce: u64,
}

/// Payload for claim approvals from TEE
public struct ClaimApprovalPayload has copy, drop {
    market_id: ID,
    user: address,
    amount: u64,
    nonce: u64,
}

/// Payload for market resolution from TEE (oracle)
public struct ResolutionPayload has copy, drop {
    market_id: ID,
    winning_outcome: u64,
    final_probabilities: vector<u64>,
}

// ========== Events ==========

/// Emitted when market is created
public struct PrivateMarketCreated has copy, drop {
    market_id: ID,
    statement: String,
    outcomes: vector<String>,
    outcome_count: u64,
    liquidity_param: u64,
    close_time: u64,
    resolve_time: u64,
    enclave_config_id: ID,
}

/// Emitted when user submits encrypted trade
/// TEE watches for this event
public struct EncryptedTradeSubmitted has copy, drop {
    market_id: ID,
    encrypted_data: vector<u8>,  // SEAL encrypted: {outcome, amount}
    encryption_id: vector<u8>,   // For SEAL key derivation
    sender: address,
    payment_amount: u64,
    timestamp: u64,
}

/// Emitted when TEE updates market state
public struct MarketStateUpdated has copy, drop {
    market_id: ID,
    outcome_probabilities: vector<u64>,
    total_volume: u64,
    trade_count: u64,
    nonce: u64,
}

/// Emitted when market is resolved
public struct PrivateMarketResolved has copy, drop {
    market_id: ID,
    winning_outcome: u64,
    winning_outcome_name: String,
    final_probabilities: vector<u64>,
}

/// Emitted when user claims winnings
public struct WinningsClaimed has copy, drop {
    market_id: ID,
    user: address,
    amount: u64,
}

// ========== Enclave Management ==========

/// Create enclave admin capability (one-time setup)
public fun create_enclave_admin_cap(ctx: &mut TxContext): EnclaveAdminCap {
    EnclaveAdminCap {
        id: object::new(ctx),
    }
}

/// Create enclave configuration with expected PCRs
public fun create_enclave_config(
    cap: &EnclaveAdminCap,
    name: String,
    pcr0: vector<u8>,
    pcr1: vector<u8>,
    pcr2: vector<u8>,
    ctx: &mut TxContext,
) {
    let config = EnclaveConfig {
        id: object::new(ctx),
        name,
        pcrs: Pcrs { pcr0, pcr1, pcr2 },
        capability_id: object::id(cap),
        version: 0,
    };
    transfer::share_object(config);
}

/// Register an enclave instance (called after TEE deployment)
/// In production, this would verify NitroAttestationDocument
public fun register_enclave(
    config: &EnclaveConfig,
    enclave_pk: vector<u8>,
    // In production: attestation_document: NitroAttestationDocument,
    ctx: &mut TxContext,
) {
    // In production, verify attestation document PCRs match config
    // let pk = load_pk_from_attestation(&config, &attestation_document);

    let enclave = RegisteredEnclave {
        id: object::new(ctx),
        pk: enclave_pk,
        config_version: config.version,
        owner: ctx.sender(),
    };
    transfer::share_object(enclave);
}

/// Update PCRs (for enclave upgrades)
public fun update_pcrs(
    config: &mut EnclaveConfig,
    cap: &EnclaveAdminCap,
    pcr0: vector<u8>,
    pcr1: vector<u8>,
    pcr2: vector<u8>,
) {
    assert!(object::id(cap) == config.capability_id, EInvalidEnclave);
    config.pcrs = Pcrs { pcr0, pcr1, pcr2 };
    config.version = config.version + 1;
}

// ========== SEAL Integration ==========

/// SEAL approval function - called by SEAL key servers
/// Returns true if the caller (TEE) is authorized to decrypt
public fun seal_approve(
    market: &PrivateMarket,
    enclave: &RegisteredEnclave,
    config: &EnclaveConfig,
): bool {
    // Verify enclave is registered for this market's config
    object::id(config) == market.enclave_config_id &&
    enclave.config_version == config.version
}

// ========== Market Creation ==========

/// Create a private market
public fun create_private_market(
    statement: String,
    outcomes: vector<String>,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    enclave_config: &EnclaveConfig,
    seal_key_servers: vector<address>,
    seal_public_keys: vector<vector<u8>>,
    seal_threshold: u8,
    ctx: &mut TxContext,
) {
    let outcome_count = outcomes.length();

    // Validate
    assert!(outcome_count >= 2 && outcome_count <= 10, EInvalidOutcomeCount);
    assert!(liquidity_param >= MIN_LIQUIDITY_PARAM, EInvalidLiquidityParam);
    assert!(liquidity_param <= MAX_LIQUIDITY_PARAM, EInvalidLiquidityParam);

    let funding_amount = coin::value(&initial_funding);
    assert!(funding_amount > 0, EInsufficientFunding);

    // Initialize equal probabilities
    let mut outcome_probabilities = vector::empty<u64>();
    let equal_prob = 10000 / outcome_count;
    let mut i = 0;
    while (i < outcome_count) {
        vector::push_back(&mut outcome_probabilities, equal_prob);
        i = i + 1;
    };

    let market_uid = object::new(ctx);
    let market_id = object::uid_to_inner(&market_uid);

    let market = PrivateMarket {
        id: market_uid,
        statement,
        outcomes,
        outcome_count,
        creator: ctx.sender(),
        created_at: ctx.epoch_timestamp_ms(),
        close_time,
        resolve_time,
        walrus_cid,
        liquidity_param,
        outcome_probabilities,
        total_volume: 0,
        trade_count: 0,
        balance: coin::into_balance(initial_funding),
        initial_funding: funding_amount,
        enclave_config_id: object::id(enclave_config),
        seal_key_servers,
        seal_public_keys,
        seal_threshold,
        is_resolved: false,
        winning_outcome: option::none(),
        state_nonce: 0,
        processed_claims: vector::empty(),
    };

    event::emit(PrivateMarketCreated {
        market_id,
        statement: market.statement,
        outcomes: market.outcomes,
        outcome_count: market.outcome_count,
        liquidity_param,
        close_time,
        resolve_time,
        enclave_config_id: object::id(enclave_config),
    });

    transfer::share_object(market);
}

// ========== Trade Submission ==========

/// Submit encrypted trade - TEE will process
/// User encrypts {outcome_index: u8, amount: u64} with SEAL
public fun submit_encrypted_trade(
    market: &mut PrivateMarket,
    encrypted_data: vector<u8>,
    encryption_id: vector<u8>,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    let payment_amount = coin::value(&payment);

    // Add payment to market balance (TEE will handle refunds if needed)
    balance::join(&mut market.balance, coin::into_balance(payment));

    // Emit event for TEE to process
    event::emit(EncryptedTradeSubmitted {
        market_id: object::uid_to_inner(&market.id),
        encrypted_data,
        encryption_id,
        sender: ctx.sender(),
        payment_amount,
        timestamp: ctx.epoch_timestamp_ms(),
    });
}

// ========== TEE State Updates ==========

/// Update market state - only callable by verified TEE
public fun update_market_state(
    market: &mut PrivateMarket,
    enclave: &RegisteredEnclave,
    config: &EnclaveConfig,
    outcome_probabilities: vector<u64>,
    volume_delta: u64,
    trade_count_delta: u64,
    timestamp_ms: u64,
    signature: vector<u8>,
    ctx: &TxContext,
) {
    // Verify enclave is valid for this market
    assert!(object::id(config) == market.enclave_config_id, EInvalidEnclave);
    assert!(enclave.config_version == config.version, EInvalidEnclave);

    let expected_nonce = market.state_nonce + 1;

    // Create payload for signature verification
    let payload = StateUpdatePayload {
        market_id: object::uid_to_inner(&market.id),
        outcome_probabilities,
        volume_delta,
        trade_count_delta,
        nonce: expected_nonce,
    };

    // Verify TEE signature
    let intent_msg = IntentMessage {
        intent: INTENT_STATE_UPDATE,
        timestamp_ms,
        payload,
    };
    let msg_bytes = bcs::to_bytes(&intent_msg);
    assert!(
        ed25519::ed25519_verify(&signature, &enclave.pk, &msg_bytes),
        EInvalidTeeSignature
    );

    // Update state
    market.outcome_probabilities = outcome_probabilities;
    market.total_volume = market.total_volume + volume_delta;
    market.trade_count = market.trade_count + trade_count_delta;
    market.state_nonce = expected_nonce;

    event::emit(MarketStateUpdated {
        market_id: object::uid_to_inner(&market.id),
        outcome_probabilities: market.outcome_probabilities,
        total_volume: market.total_volume,
        trade_count: market.trade_count,
        nonce: market.state_nonce,
    });
}

// ========== Resolution (TEE Oracle) ==========

/// Resolve market - called by TEE acting as oracle
public fun resolve_market(
    market: &mut PrivateMarket,
    enclave: &RegisteredEnclave,
    config: &EnclaveConfig,
    winning_outcome: u64,
    final_probabilities: vector<u64>,
    timestamp_ms: u64,
    signature: vector<u8>,
    ctx: &TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, EMarketNotResolved);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    // Verify enclave
    assert!(object::id(config) == market.enclave_config_id, EInvalidEnclave);
    assert!(enclave.config_version == config.version, EInvalidEnclave);

    // Create payload for signature verification
    let payload = ResolutionPayload {
        market_id: object::uid_to_inner(&market.id),
        winning_outcome,
        final_probabilities,
    };

    let intent_msg = IntentMessage {
        intent: INTENT_RESOLUTION,
        timestamp_ms,
        payload,
    };
    let msg_bytes = bcs::to_bytes(&intent_msg);
    assert!(
        ed25519::ed25519_verify(&signature, &enclave.pk, &msg_bytes),
        EInvalidTeeSignature
    );

    // Update state
    market.is_resolved = true;
    market.winning_outcome = option::some(winning_outcome);
    market.outcome_probabilities = final_probabilities;

    let winning_name = *market.outcomes.borrow(winning_outcome);

    event::emit(PrivateMarketResolved {
        market_id: object::uid_to_inner(&market.id),
        winning_outcome,
        winning_outcome_name: winning_name,
        final_probabilities,
    });
}

// ========== Claims ==========

/// Claim winnings with TEE approval
/// TEE signs the claim amount based on internal position tracking
public fun claim_winnings(
    market: &mut PrivateMarket,
    enclave: &RegisteredEnclave,
    config: &EnclaveConfig,
    amount: u64,
    claim_nonce: u64,
    timestamp_ms: u64,
    signature: vector<u8>,
    ctx: &mut TxContext,
): Coin<SUI> {
    assert!(market.is_resolved, EMarketNotResolved);

    let claimer = ctx.sender();

    // Check not already claimed
    assert!(!vector::contains(&market.processed_claims, &claimer), EClaimAlreadyProcessed);

    // Verify enclave
    assert!(object::id(config) == market.enclave_config_id, EInvalidEnclave);
    assert!(enclave.config_version == config.version, EInvalidEnclave);

    // Verify TEE signature on claim
    let payload = ClaimApprovalPayload {
        market_id: object::uid_to_inner(&market.id),
        user: claimer,
        amount,
        nonce: claim_nonce,
    };

    let intent_msg = IntentMessage {
        intent: INTENT_CLAIM_APPROVAL,
        timestamp_ms,
        payload,
    };
    let msg_bytes = bcs::to_bytes(&intent_msg);
    assert!(
        ed25519::ed25519_verify(&signature, &enclave.pk, &msg_bytes),
        EInvalidClaimSignature
    );

    // Check sufficient balance
    assert!(balance::value(&market.balance) >= amount, EInsufficientBalance);

    // Mark as claimed
    vector::push_back(&mut market.processed_claims, claimer);

    // Transfer funds
    let payout = balance::split(&mut market.balance, amount);

    event::emit(WinningsClaimed {
        market_id: object::uid_to_inner(&market.id),
        user: claimer,
        amount,
    });

    coin::from_balance(payout, ctx)
}

// ========== View Functions ==========

public fun get_probabilities(market: &PrivateMarket): vector<u64> {
    market.outcome_probabilities
}

public fun get_total_volume(market: &PrivateMarket): u64 {
    market.total_volume
}

public fun get_trade_count(market: &PrivateMarket): u64 {
    market.trade_count
}

public fun is_resolved(market: &PrivateMarket): bool {
    market.is_resolved
}

public fun get_winning_outcome(market: &PrivateMarket): Option<u64> {
    market.winning_outcome
}

public fun get_outcomes(market: &PrivateMarket): vector<String> {
    market.outcomes
}

public fun get_outcome_count(market: &PrivateMarket): u64 {
    market.outcome_count
}

public fun get_seal_config(market: &PrivateMarket): (vector<address>, vector<vector<u8>>, u8) {
    (market.seal_key_servers, market.seal_public_keys, market.seal_threshold)
}

public fun get_enclave_config_id(market: &PrivateMarket): ID {
    market.enclave_config_id
}

public fun get_enclave_pk(enclave: &RegisteredEnclave): vector<u8> {
    enclave.pk
}

// ========== Test Helpers ==========

#[test_only]
public fun init_for_testing(_ctx: &mut TxContext) {}
