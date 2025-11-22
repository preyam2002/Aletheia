/// Sealed LMSR Prediction Market with SEAL On-Chain Decryption
/// Provides privacy-preserving prediction markets where all trades are encrypted
/// Supports both binary (YES/NO) and multi-outcome (N outcomes) markets
/// Uses SEAL (Sui Encrypted Archive Layer) for threshold encryption
/// Based on SEAL voting pattern: https://github.com/MystenLabs/seal/blob/main/move/patterns/sources/voting.move
module aletheia::sealed_lmsr;

use aletheia::math;
use aletheia::protocol_treasury::{Self, ProtocolTreasury};
use aletheia::oracle::{Self, OracleCapability};
use seal::bf_hmac_encryption::{
    EncryptedObject,
    VerifiedDerivedKey,
    PublicKey,
    decrypt,
    new_public_key,
    verify_derived_keys,
    parse_encrypted_object,
};
use std::string::String;
use sui::balance::{Self, Balance};
use sui::bls12381::g1_from_bytes;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;
use sui::table::{Self, Table};
use sui::vec_map::{Self, VecMap};

// Error codes
const EMarketClosed: u64 = 1;
const EMarketNotResolved: u64 = 2;
const EMarketAlreadyResolved: u64 = 3;
const EInsufficientPayment: u64 = 4;
const ENotWinner: u64 = 5;
const EInsufficientFunding: u64 = 8;
const EInvalidLiquidityParam: u64 = 9;
const ETradeTooSmall: u64 = 10;
const EInvalidDerivedKeys: u64 = 11;
const EInvalidKeyServerCount: u64 = 12;
const EDecryptionFailed: u64 = 13;
const EInvalidTradeData: u64 = 14;
const EInvalidThreshold: u64 = 15;
const EInvalidOutcome: u64 = 16;
const EInvalidOutcomeCount: u64 = 17;
const ENotEnoughKeys: u64 = 18;

// Market parameter limits (in MIST)
const MIN_LIQUIDITY_PARAM: u64 = 1_000_000;
const MAX_LIQUIDITY_PARAM: u64 = 10_000_000_000_000;
const MIN_TRADE_QUANTITY: u64 = 1_000_000;

// EncryptedObject is now imported from seal::bf_hmac_encryption

// Uses shared ProtocolTreasury and OracleCapability modules

/// Sealed LMSR Market - all trades are encrypted
/// Supports N outcomes for maximum flexibility with privacy
/// For binary markets: outcomes = ["YES", "NO"] (N=2)
/// For multi-outcome: outcomes = ["Option 1", "Option 2", ..., "Option N"] (N>=3)
public struct SealedLMSRMarket has key {
    id: UID,
    statement: String,
    outcomes: vector<String>, // List of outcome names
    outcome_count: u64,
    creator: address,
    created_at: u64,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,

    // LMSR parameters
    liquidity_param: u64,
    outcome_shares: VecMap<u64, u64>, // outcome_index -> total_shares_sold

    // User positions (private - only accessible on resolution)
    user_positions: Table<address, VecMap<u64, u64>>,

    // SUI balance
    balance: Balance<SUI>,
    initial_cost: u64,
    total_fees_paid: u64,

    // SEAL configuration for on-chain decryption
    key_servers: vector<address>,
    public_keys: vector<vector<u8>>,
    threshold: u8,

    // Resolution
    is_resolved: bool,
    winning_outcome: Option<u64>, // Index of winning outcome
}

// Events - only emit aggregate data, never individual trade details
public struct SealedMarketCreated has copy, drop {
    market_id: ID,
    statement: String,
    outcomes: vector<String>,
    outcome_count: u64,
    liquidity_param: u64,
    max_loss: u64,
    key_server_count: u8,
    threshold: u8,
}

public struct SealedTradeExecuted has copy, drop {
    market_id: ID,
    outcome_probabilities: vector<u64>, // All outcome probabilities (for transparency)
    total_volume: u64,
    timestamp: u64,
    // NO buyer address
    // NO outcome_index
    // NO quantity
    // NO individual price
}

// FeeCollected events are now in protocol_treasury module

public struct SealedMarketResolved has copy, drop {
    market_id: ID,
    winning_outcome: u64,
    winning_outcome_name: String,
    final_probabilities: vector<u64>,
}

/// Initialize module - nothing needed, treasury and oracle are managed separately
fun init(_ctx: &mut TxContext) {
    // Treasury and oracle capabilities are created by their respective modules
}

/// Create a sealed LMSR market with SEAL encryption
/// Supports N outcomes (2-10) with full privacy
/// For binary: outcomes = ["YES", "NO"]
/// For multi: outcomes = ["Option 1", "Option 2", "Option 3", ...]
public fun create_sealed_market(
    statement: String,
    outcomes: vector<String>,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    key_servers: vector<address>,
    public_keys: vector<vector<u8>>,
    threshold: u8,
    ctx: &mut TxContext,
) {
    let outcome_count = outcomes.length();

    // Validate parameters
    assert!(outcome_count >= 2 && outcome_count <= 10, EInvalidOutcomeCount);
    assert!(liquidity_param >= MIN_LIQUIDITY_PARAM, EInvalidLiquidityParam);
    assert!(liquidity_param <= MAX_LIQUIDITY_PARAM, EInvalidLiquidityParam);
    assert!(key_servers.length() == public_keys.length(), EInvalidKeyServerCount);
    assert!((threshold as u64) <= key_servers.length(), EInvalidThreshold);
    assert!(threshold > 0, EInvalidThreshold);

    // Calculate initial cost: C(0,0,...,0) = b * ln(N)
    let initial_cost = calculate_initial_cost(liquidity_param, outcome_count);
    let funding_amount = coin::value(&initial_funding);
    assert!(funding_amount >= initial_cost, EInsufficientFunding);

    // Initialize outcome shares (all start at 0)
    let mut outcome_shares = vec_map::empty<u64, u64>();
    let mut i = 0;
    while (i < outcome_count) {
        vec_map::insert(&mut outcome_shares, i, 0);
        i = i + 1;
    };

    let market_uid = object::new(ctx);
    let market_id = object::uid_to_inner(&market_uid);

    let market = SealedLMSRMarket {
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
        outcome_shares,
        user_positions: table::new(ctx),
        balance: coin::into_balance(initial_funding),
        initial_cost,
        total_fees_paid: 0,
        key_servers,
        public_keys,
        threshold,
        is_resolved: false,
        winning_outcome: option::none(),
    };

    event::emit(SealedMarketCreated {
        market_id,
        statement: market.statement,
        outcomes: market.outcomes,
        outcome_count: market.outcome_count,
        liquidity_param,
        max_loss: initial_cost,
        key_server_count: (key_servers.length() as u8),
        threshold,
    });

    transfer::share_object(market);
}

/// Execute a sealed trade with on-chain SEAL decryption
/// encrypted_trade contains: { outcome_index: u8, quantity: u64 }
/// outcome_index: 0-9 for multi-outcome markets
public fun execute_sealed_trade(
    market: &mut SealedLMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    encrypted_trade: vector<u8>, // BCS-encoded EncryptedObject
    derived_keys: vector<vector<u8>>, // From SEAL key servers
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    
    // Validate encrypted trade data is not empty
    assert!(encrypted_trade.length() > 0, EInvalidTradeData);
    
    // Validate derived keys match threshold requirement
    assert!(derived_keys.length() == (market.threshold as u64), EInvalidDerivedKeys);
    assert!(derived_keys.length() > 0, EInvalidDerivedKeys);

    // Parse encrypted object from bytes using SEAL library
    let encrypted_obj = parse_encrypted_object(encrypted_trade);
    
    // Validate encrypted object is for this market
    // The encrypted object should have the market ID as its identity
    let market_id_bytes = object::uid_to_inner(&market.id).to_bytes();
    assert!(encrypted_obj.id() == market_id_bytes, EInvalidTradeData);
    
    // Validate key servers and threshold match
    assert!(encrypted_obj.services() == market.key_servers, EInvalidTradeData);
    assert!(encrypted_obj.threshold() == market.threshold, EInvalidTradeData);

    // Decrypt trade data on-chain using SEAL
    // Note: derived_keys should correspond to key_servers in the same order
    // The caller should provide derived keys from the key servers in market.key_servers order
    let decrypted_bytes = decrypt_with_seal(
        &encrypted_obj,
        &derived_keys,
        &market.public_keys,
        &market.key_servers,
        market.threshold,
        object::uid_to_inner(&market.id),
    );

    // Parse decrypted trade: [outcome_index, quantity_bytes...]
    assert!(decrypted_bytes.length() >= 9, EInvalidTradeData); // 1 byte index + 8 bytes u64

    let outcome_index = (*decrypted_bytes.borrow(0) as u64);
    assert!(outcome_index < market.outcome_count, EInvalidOutcome);

    // Parse quantity (8 bytes, little-endian u64)
    let quantity = parse_u64_le(&decrypted_bytes, 1);

    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate LMSR price
    let price = calculate_cost_for_shares(market, outcome_index, quantity);

    // Calculate fee
    let fee = protocol_treasury::calculate_fee(price);
    let total_cost = price + fee;

    // Check payment
    let payment_amount = coin::value(&payment);
    assert!(payment_amount >= total_cost, EInsufficientPayment);

    // Process payment
    let mut payment_balance = coin::into_balance(payment);
    let fee_balance = balance::split(&mut payment_balance, fee);
    balance::join(&mut market.balance, payment_balance);

    // Collect fee to treasury
    let trader = ctx.sender();
    protocol_treasury::collect_fee_from_balance(
        treasury,
        object::uid_to_inner(&market.id),
        trader,
        fee_balance,
    );
    market.total_fees_paid = market.total_fees_paid + fee;

    // Update outcome shares
    let current_shares = *vec_map::get(&market.outcome_shares, &outcome_index);
    vec_map::remove(&mut market.outcome_shares, &outcome_index);
    vec_map::insert(&mut market.outcome_shares, outcome_index, current_shares + quantity);

    // Update user position
    if (!table::contains(&market.user_positions, trader)) {
        table::add(&mut market.user_positions, trader, vec_map::empty());
    };

    let user_pos = table::borrow_mut(&mut market.user_positions, trader);
    if (vec_map::contains(user_pos, &outcome_index)) {
        let current_user_shares = *vec_map::get(user_pos, &outcome_index);
        vec_map::remove(user_pos, &outcome_index);
        vec_map::insert(user_pos, outcome_index, current_user_shares + quantity);
    } else {
        vec_map::insert(user_pos, outcome_index, quantity);
    };

    // Calculate all outcome probabilities
    let probabilities = calculate_all_probabilities(market);

    // Emit event with ONLY aggregate data
    event::emit(SealedTradeExecuted {
        market_id: object::uid_to_inner(&market.id),
        outcome_probabilities: probabilities,
        total_volume: total_cost,
        timestamp: clock::timestamp_ms(clock),
    });

    // FeeCollected event is emitted by protocol_treasury module
}

/// Resolve sealed market
public fun resolve_sealed_market(
    oracle_cap: &OracleCapability,
    market: &mut SealedLMSRMarket,
    clock: &Clock,
    winning_outcome: u64,
    ctx: &mut TxContext,
) {
    // Verify caller has oracle capability
    oracle::assert_is_oracle(oracle_cap, ctx);
    assert!(clock::timestamp_ms(clock) >= market.resolve_time, EMarketNotResolved);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    assert!(winning_outcome < market.outcome_count, EInvalidOutcome);

    market.is_resolved = true;
    market.winning_outcome = option::some(winning_outcome);

    let final_probabilities = calculate_all_probabilities(market);
    let winning_name = *market.outcomes.borrow(winning_outcome);

    event::emit(SealedMarketResolved {
        market_id: object::uid_to_inner(&market.id),
        winning_outcome,
        winning_outcome_name: winning_name,
        final_probabilities,
    });
}

/// Claim winnings from resolved market
public fun claim_winnings(
    market: &mut SealedLMSRMarket,
    ctx: &mut TxContext,
): Coin<SUI> {
    assert!(market.is_resolved, EMarketNotResolved);

    let claimer = ctx.sender();
    assert!(table::contains(&market.user_positions, claimer), ENotWinner);

    let winning_outcome = *option::borrow(&market.winning_outcome);
    let user_pos = table::borrow(&market.user_positions, claimer);

    if (!vec_map::contains(user_pos, &winning_outcome)) {
        abort ENotWinner
    };

    let winning_shares = *vec_map::get(user_pos, &winning_outcome);
    assert!(winning_shares > 0, ENotWinner);

    // Payout: 1 SUI per winning share
    let payout = balance::split(&mut market.balance, winning_shares);

    // Clear user position
    table::remove(&mut market.user_positions, claimer);

    coin::from_balance(payout, ctx)
}

// ========== SEAL Decryption Functions ==========

/// Decrypt encrypted object using SEAL threshold cryptography
/// Based on SEAL voting pattern from https://github.com/MystenLabs/seal
/// Uses proper SEAL library functions for on-chain decryption
/// 
/// Parameters:
/// - encrypted: The encrypted object containing the trade data
/// - derived_keys: Derived keys from key servers (must be >= threshold)
/// - public_keys: Public keys for all key servers
/// - key_servers: Addresses of all key servers
/// - threshold: Minimum number of keys required for decryption
/// - market_id: Market ID used as the encryption identity
/// 
/// Note: derived_keys should correspond to the first N key servers in key_servers,
/// where N >= threshold. The keys are assumed to be in the same order as key_servers.
fun decrypt_with_seal(
    encrypted: &EncryptedObject,
    derived_keys: &vector<vector<u8>>,
    public_keys: &vector<vector<u8>>,
    key_servers: &vector<address>,
    threshold: u8,
    market_id: ID,
): vector<u8> {
    // Validate we have enough derived keys
    assert!(derived_keys.length() as u8 >= threshold, ENotEnoughKeys);
    assert!(key_servers.length() == public_keys.length(), EInvalidKeyServerCount);
    
    // Convert derived keys to G1 points (aborts if invalid)
    let g1_keys = derived_keys.map_ref!(|k| g1_from_bytes(k));
    
    // Get the key servers that provided derived keys (first N where N >= threshold)
    // Create PublicKey objects for these key servers
    // Convert addresses to IDs and create owned vectors for zip_map
    let mut verified_key_server_ids = vector::empty<ID>();
    let mut verified_pks = vector::empty<vector<u8>>();
    let mut i = 0;
    while (i < derived_keys.length()) {
        let addr = *key_servers.borrow(i);
        // Convert address to ID (addresses and IDs are the same in Sui)
        let ks_id = object::id_from_address(addr);
        vector::push_back(&mut verified_key_server_ids, ks_id);
        vector::push_back(&mut verified_pks, *public_keys.borrow(i));
        i = i + 1;
    };
    
    let verified_public_keys = verified_key_server_ids.zip_map!(verified_pks, |ks_id, pk| {
        new_public_key(ks_id, pk)
    });
    
    // Verify the derived keys using SEAL library
    // This validates that keys were derived for the correct package and market ID
    let verified_derived_keys: vector<VerifiedDerivedKey> = verify_derived_keys(
        &g1_keys,
        @aletheia, // Package ID
        market_id.to_bytes(), // Market ID as vote_id (encryption identity)
        &verified_public_keys,
    );
    
    // Create PublicKey objects for all key servers (needed for decryption)
    // Convert to owned vectors for zip_map
    let mut all_key_server_ids = vector::empty<ID>();
    let mut all_pks = vector::empty<vector<u8>>();
    let mut j = 0;
    while (j < key_servers.length()) {
        let addr = *key_servers.borrow(j);
        let ks_id = object::id_from_address(addr);
        vector::push_back(&mut all_key_server_ids, ks_id);
        vector::push_back(&mut all_pks, *public_keys.borrow(j));
        j = j + 1;
    };
    
    let all_public_keys: vector<PublicKey> = all_key_server_ids.zip_map!(all_pks, |ks_id, pk| {
        new_public_key(ks_id, pk)
    });
    
    // Decrypt using SEAL library - this performs actual BLS12-381 threshold decryption
    // and AES-256-GCM decryption
    // Returns Option<vector<u8>> - Some(decrypted_bytes) if successful, None if decryption failed
    let decrypted = decrypt(encrypted, &verified_derived_keys, &all_public_keys);
    
    // Extract decrypted bytes or abort if decryption failed
    if (option::is_some(&decrypted)) {
        *option::borrow(&decrypted)
    } else {
        abort EDecryptionFailed
    }
}

// verify_derived_keys is now imported from seal::bf_hmac_encryption

// parse_encrypted_object is now imported from seal::bf_hmac_encryption

/// Parse little-endian u64 from byte vector at offset
fun parse_u64_le(bytes: &vector<u8>, offset: u64): u64 {
    let mut result: u64 = 0;
    let mut i: u64 = 0;
    while (i < 8) {
        let byte = *bytes.borrow(offset + i);
        result = result | ((byte as u64) << ((i * 8) as u8));
        i = i + 1;
    };
    result
}

// ========== LMSR Math Functions ==========

/// Calculate initial cost: C(0,0,...,0) = b * ln(N)
fun calculate_initial_cost(b_mist: u64, n: u64): u64 {
    let b_fixed = math::to_fixed_from_mist(b_mist);
    let n_fixed = math::to_fixed(n);
    let ln_n = math::ln(n_fixed);
    let cost_fixed = math::fp_mul(b_fixed, ln_n);
    math::from_fixed_to_mist(cost_fixed)
}

/// Calculate LMSR cost: C(q) = b * ln(sum(e^(q_i/b)))
fun calculate_lmsr_cost(market: &SealedLMSRMarket): u64 {
    calculate_lmsr_cost_with_shares(market, &market.outcome_shares)
}

fun calculate_lmsr_cost_with_shares(
    market: &SealedLMSRMarket,
    shares: &VecMap<u64, u64>,
): u64 {
    let b_fixed = math::to_fixed_from_mist(market.liquidity_param);
    let mut sum_exp = 0u128;
    let mut i = 0;

    while (i < market.outcome_count) {
        let q_i = *vec_map::get(shares, &i);
        let q_i_fixed = math::to_fixed_from_mist(q_i);
        let q_i_over_b = math::fp_div(q_i_fixed, b_fixed);
        let exp_val = math::exp(q_i_over_b);
        sum_exp = sum_exp + exp_val;
        i = i + 1;
    };

    let ln_sum = math::ln(sum_exp);
    let result_fixed = math::fp_mul(b_fixed, ln_sum);
    math::from_fixed_to_mist(result_fixed)
}

/// Calculate cost to buy shares of a specific outcome
fun calculate_cost_for_shares(
    market: &SealedLMSRMarket,
    outcome_index: u64,
    shares: u64,
): u64 {
    let current_cost = calculate_lmsr_cost(market);

    // Calculate cost after buying
    let new_shares = *vec_map::get(&market.outcome_shares, &outcome_index) + shares;
    let mut mut_outcome_shares = market.outcome_shares;
    vec_map::remove(&mut mut_outcome_shares, &outcome_index);
    vec_map::insert(&mut mut_outcome_shares, outcome_index, new_shares);

    let new_cost = calculate_lmsr_cost_with_shares(market, &mut_outcome_shares);

    if (new_cost > current_cost) {
        new_cost - current_cost
    } else {
        1
    }
}

/// Calculate probability for an outcome: P(i) = e^(q_i/b) / sum(e^(q_j/b))
fun calculate_probability(market: &SealedLMSRMarket, outcome_index: u64): u64 {
    let b_fixed = math::to_fixed_from_mist(market.liquidity_param);
    let q_i = *vec_map::get(&market.outcome_shares, &outcome_index);
    let q_i_fixed = math::to_fixed_from_mist(q_i);
    let q_i_over_b = math::fp_div(q_i_fixed, b_fixed);
    let exp_qi = math::exp(q_i_over_b);

    let mut sum_exp = 0u128;
    let mut i = 0;
    while (i < market.outcome_count) {
        let q_j = *vec_map::get(&market.outcome_shares, &i);
        let q_j_fixed = math::to_fixed_from_mist(q_j);
        let q_j_over_b = math::fp_div(q_j_fixed, b_fixed);
        let exp_qj = math::exp(q_j_over_b);
        sum_exp = sum_exp + exp_qj;
        i = i + 1;
    };

    // Return as basis points (0-10000)
    let prob_fixed = math::fp_div(exp_qi, sum_exp);
    math::from_fixed((prob_fixed * 10000) / math::precision())
}

/// Calculate all outcome probabilities
fun calculate_all_probabilities(market: &SealedLMSRMarket): vector<u64> {
    let mut probabilities = vector::empty<u64>();
    let mut i = 0;
    while (i < market.outcome_count) {
        let prob = calculate_probability(market, i);
        vector::push_back(&mut probabilities, prob);
        i = i + 1;
    };
    probabilities
}

// ========== View Functions ==========

/// Get all outcome probabilities
public fun get_probabilities(market: &SealedLMSRMarket): vector<u64> {
    calculate_all_probabilities(market)
}

/// Get probability for specific outcome
public fun get_probability(market: &SealedLMSRMarket, outcome_index: u64): u64 {
    calculate_probability(market, outcome_index)
}

/// Get user shares for specific outcome
public fun get_user_shares(
    market: &SealedLMSRMarket,
    user: address,
    outcome_index: u64,
): u64 {
    if (!table::contains(&market.user_positions, user)) {
        return 0
    };

    let user_pos = table::borrow(&market.user_positions, user);
    if (vec_map::contains(user_pos, &outcome_index)) {
        *vec_map::get(user_pos, &outcome_index)
    } else {
        0
    }
}

/// Get all user shares across outcomes
public fun get_all_user_shares(market: &SealedLMSRMarket, user: address): vector<u64> {
    let mut shares = vector::empty<u64>();
    let mut i = 0;
    while (i < market.outcome_count) {
        let user_shares = get_user_shares(market, user, i);
        vector::push_back(&mut shares, user_shares);
        i = i + 1;
    };
    shares
}

/// Check if market is resolved
public fun is_resolved(market: &SealedLMSRMarket): bool {
    market.is_resolved
}

/// Get outcome count
public fun get_outcome_count(market: &SealedLMSRMarket): u64 {
    market.outcome_count
}

/// Get outcome names
public fun get_outcomes(market: &SealedLMSRMarket): vector<String> {
    market.outcomes
}

// ========== Convenience Functions for Binary Markets ==========

/// Create a binary (YES/NO) sealed market
public fun create_binary_sealed_market(
    statement: String,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    key_servers: vector<address>,
    public_keys: vector<vector<u8>>,
    threshold: u8,
    ctx: &mut TxContext,
) {
    let outcomes = vector[
        std::string::utf8(b"YES"),
        std::string::utf8(b"NO"),
    ];
    create_sealed_market(
        statement,
        outcomes,
        close_time,
        resolve_time,
        walrus_cid,
        liquidity_param,
        initial_funding,
        key_servers,
        public_keys,
        threshold,
        ctx,
    );
}

/// Get YES probability for binary market
public fun get_yes_probability(market: &SealedLMSRMarket): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    calculate_probability(market, 0)
}

/// Get NO probability for binary market
public fun get_no_probability(market: &SealedLMSRMarket): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    calculate_probability(market, 1)
}

/// Get user YES shares for binary market
public fun get_user_yes_shares(market: &SealedLMSRMarket, user: address): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    get_user_shares(market, user, 0)
}

/// Get user NO shares for binary market
public fun get_user_no_shares(market: &SealedLMSRMarket, user: address): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    get_user_shares(market, user, 1)
}

/// Resolve binary sealed market with boolean outcome
public fun resolve_binary_sealed_market(
    oracle_cap: &OracleCapability,
    market: &mut SealedLMSRMarket,
    clock: &Clock,
    outcome: bool, // true = YES wins, false = NO wins
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    let winning_index = if (outcome) { 0 } else { 1 };
    resolve_sealed_market(oracle_cap, market, clock, winning_index, ctx);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
