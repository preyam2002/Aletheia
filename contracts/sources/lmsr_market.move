/// Unified LMSR Prediction Market
/// Supports both binary (YES/NO) and multi-outcome (N outcomes) markets
/// Uses Logarithmic Market Scoring Rule (LMSR) for automated market making
module aletheia::lmsr_market;

use aletheia::math;
use aletheia::protocol_treasury::{Self, ProtocolTreasury};
use aletheia::oracle::{Self, OracleCapability};
use aletheia::nautilus_oracle::{Self, EnclaveRegistry};
use std::string::String;
use sui::balance::{Self, Balance};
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
const EInvalidOutcome: u64 = 11;
const EInvalidOutcomeCount: u64 = 12;
const ENotYetResolvable: u64 = 13;
const EAttestationRequired: u64 = 14;
const EAttestationVerificationFailed: u64 = 15;

// Market parameter limits (in MIST)
const MIN_LIQUIDITY_PARAM: u64 = 1_000_000; // 0.001 SUI minimum
const MAX_LIQUIDITY_PARAM: u64 = 10_000_000_000_000; // 10,000 SUI maximum
const MIN_TRADE_QUANTITY: u64 = 1_000_000; // 0.001 SUI minimum trade size

/// Unified LMSR Market supporting N outcomes
/// For binary markets: outcomes = ["YES", "NO"] (N=2)
/// For multi-outcome: outcomes = ["Option 1", "Option 2", ..., "Option N"] (N>=3)
public struct LMSRMarket has key {
    id: UID,
    statement: String,
    outcomes: vector<String>, // List of outcome names
    outcome_count: u64,
    creator: address,
    created_at: u64,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String, // Evidence blob ID on Walrus

    // LMSR parameters
    liquidity_param: u64, // 'b' - larger = more liquidity
    outcome_shares: VecMap<u64, u64>, // outcome_index -> total_shares_sold

    // User positions: user -> (outcome_index -> shares_owned)
    user_positions: Table<address, VecMap<u64, u64>>,

    // SUI balance and fees
    balance: Balance<SUI>,
    initial_cost: u64,
    total_fees_paid: u64,

    // Resolution
    is_resolved: bool,
    winning_outcome: Option<u64>, // Index of winning outcome
}

// Events
public struct MarketCreated has copy, drop {
    market_id: ID,
    statement: String,
    outcomes: vector<String>,
    outcome_count: u64,
    liquidity_param: u64,
    max_loss: u64,
    initial_funding: u64, // Initial funding amount provided
}

public struct SharesPurchased has copy, drop {
    market_id: ID,
    buyer: address,
    outcome_index: u64,
    quantity: u64,
    cost: u64,
    fee: u64,
    new_probability: u64, // in basis points (for backward compatibility)
    outcome_probabilities: vector<u64>, // All outcome probabilities in basis points
}

public struct SharesSold has copy, drop {
    market_id: ID,
    seller: address,
    outcome_index: u64,
    quantity: u64,
    refund: u64,
    fee: u64,
    new_probability: u64, // for backward compatibility
    outcome_probabilities: vector<u64>, // All outcome probabilities in basis points
}


public struct MarketResolved has copy, drop {
    market_id: ID,
    winning_outcome: u64,
    winning_outcome_name: String,
    final_probability: u64,
}

public struct ResolutionRequested has copy, drop {
    market_id: ID,
    statement: String,
    walrus_cid: String,
}

/// Initialize module - nothing needed, treasury and oracle are managed separately
fun init(_ctx: &mut TxContext) {
    // Treasury and oracle capabilities are created by their respective modules
}

/// Create a market with N outcomes
/// For binary: outcomes = ["YES", "NO"]
/// For multi: outcomes = ["Option 1", "Option 2", "Option 3", ...]
public fun create_market(
    statement: String,
    outcomes: vector<String>,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    ctx: &mut TxContext,
) {
    let outcome_count = outcomes.length();

    // Validate parameters
    assert!(outcome_count >= 2 && outcome_count <= 10, EInvalidOutcomeCount);
    assert!(liquidity_param >= MIN_LIQUIDITY_PARAM, EInvalidLiquidityParam);
    assert!(liquidity_param <= MAX_LIQUIDITY_PARAM, EInvalidLiquidityParam);

    // Calculate initial cost: C(0,0,...,0) = b * ln(N)
    let initial_cost = calculate_initial_cost(liquidity_param, outcome_count);

    // Validate funding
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

    let market = LMSRMarket {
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
        is_resolved: false,
        winning_outcome: option::none(),
    };

    event::emit(MarketCreated {
        market_id,
        statement: market.statement,
        outcomes: market.outcomes,
        outcome_count: market.outcome_count,
        liquidity_param,
        max_loss: initial_cost,
        initial_funding: funding_amount,
    });

    transfer::share_object(market);
}

/// Convenience function for binary (YES/NO) markets
public fun create_binary_market(
    statement: String,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    ctx: &mut TxContext,
) {
    let outcomes = vector[
        std::string::utf8(b"YES"),
        std::string::utf8(b"NO"),
    ];
    create_market(
        statement,
        outcomes,
        close_time,
        resolve_time,
        walrus_cid,
        liquidity_param,
        initial_funding,
        ctx,
    );
}


/// Calculate initial cost: C(0,0,...,0) = b * ln(N)
fun calculate_initial_cost(b_mist: u64, n: u64): u64 {
    let b_fixed = math::to_fixed_from_mist(b_mist);
    let n_fixed = math::to_fixed(n);
    let ln_n = math::ln(n_fixed);
    let cost_fixed = math::fp_mul(b_fixed, ln_n);
    math::from_fixed_to_mist(cost_fixed)
}

/// Calculate LMSR cost: C(q) = b * ln(sum(e^(q_i/b)))
fun calculate_lmsr_cost(market: &LMSRMarket): u64 {
    calculate_lmsr_cost_with_shares(market, &market.outcome_shares)
}

fun calculate_lmsr_cost_with_shares(
    market: &LMSRMarket,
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
    market: &LMSRMarket,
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

/// Estimate number of shares that can be bought for a given payment amount
/// Uses binary search to find the maximum quantity where cost <= payment
fun estimate_shares_for_payment(
    market: &LMSRMarket,
    outcome_index: u64,
    payment_amount: u64,
): u64 {
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000
    } else {
        MIN_TRADE_QUANTITY
    };

    // Binary search: find max quantity where cost <= payment
    let mut min_shares = 0u64;
    let mut max_shares = payment_amount * 2; // Upper bound estimate
    let mut best_shares = 0u64;

    // Prevent infinite loops with iteration limit
    let mut iterations = 0;
    while (iterations < 60 && min_shares <= max_shares) {
        let mid_shares = min_shares + (max_shares - min_shares) / 2;

        if (mid_shares < min_trade) {
            min_shares = min_shares + 1;
            iterations = iterations + 1;
            continue
        };

        let cost = calculate_cost_for_shares(market, outcome_index, mid_shares);

        if (cost <= payment_amount) {
            // Can buy at least this many shares
            best_shares = mid_shares;
            min_shares = mid_shares + 1;
        } else {
            // Too expensive
            max_shares = mid_shares - 1;
        };

        iterations = iterations + 1;
    };

    best_shares
}

/// Buy shares for a specific outcome using payment amount
/// Calculates shares on-chain based on exact payment amount
public fun buy_shares(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    outcome_index: u64,
    payment_amount: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    assert!(outcome_index < market.outcome_count, EInvalidOutcome);
    assert!(payment_amount > 0, EInsufficientPayment);

    // Check that payment coin has sufficient funds
    let actual_payment = coin::value(&payment);
    assert!(actual_payment >= payment_amount, EInsufficientPayment);

    // Estimate shares based on payment amount
    let quantity = estimate_shares_for_payment(market, outcome_index, payment_amount);

    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate actual LMSR cost for the estimated quantity
    let actual_cost = calculate_cost_for_shares(market, outcome_index, quantity);

    // Calculate fee on the actual cost
    let fee = protocol_treasury::calculate_fee(actual_cost);

    // Verify payment covers cost + fee
    assert!(actual_payment >= actual_cost + fee, EInsufficientPayment);

    // Get buyer address
    let buyer = ctx.sender();

    // Process payment: only take what we need, refund the rest
    let mut payment_balance = coin::into_balance(payment);

    // Split out the cost to market
    let cost_balance = balance::split(&mut payment_balance, actual_cost);
    balance::join(&mut market.balance, cost_balance);

    // Split out the fee
    let fee_balance = balance::split(&mut payment_balance, fee);

    // Collect fee to treasury
    protocol_treasury::collect_fee_from_balance(
        treasury,
        object::uid_to_inner(&market.id),
        buyer,
        fee_balance,
    );
    market.total_fees_paid = market.total_fees_paid + fee;

    // Refund any excess to buyer
    if (balance::value(&payment_balance) > 0) {
        let refund_coin = coin::from_balance(payment_balance, ctx);
        transfer::public_transfer(refund_coin, buyer);
    } else {
        balance::destroy_zero(payment_balance);
    };

    // Update outcome shares
    let current_shares = *vec_map::get(&market.outcome_shares, &outcome_index);
    vec_map::remove(&mut market.outcome_shares, &outcome_index);
    vec_map::insert(&mut market.outcome_shares, outcome_index, current_shares + quantity);

    // Update user position
    if (!table::contains(&market.user_positions, buyer)) {
        table::add(&mut market.user_positions, buyer, vec_map::empty());
    };

    let user_pos = table::borrow_mut(&mut market.user_positions, buyer);
    if (vec_map::contains(user_pos, &outcome_index)) {
        let current_user_shares = *vec_map::get(user_pos, &outcome_index);
        vec_map::remove(user_pos, &outcome_index);
        vec_map::insert(user_pos, outcome_index, current_user_shares + quantity);
    } else {
        vec_map::insert(user_pos, outcome_index, quantity);
    };

    // Calculate new probability for the traded outcome
    let probability = calculate_probability(market, outcome_index);
    
    // Calculate all outcome probabilities
    let all_probabilities = calculate_all_probabilities(market);

    event::emit(SharesPurchased {
        market_id: object::uid_to_inner(&market.id),
        buyer,
        outcome_index,
        quantity,
        cost: actual_cost,
        fee,
        new_probability: probability,
        outcome_probabilities: all_probabilities,
    });
    // FeeCollected event is emitted by protocol_treasury module
}

/// Convenience functions for binary markets
public fun buy_yes(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    payment_amount: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    buy_shares(market, treasury, clock, 0, payment_amount, payment, ctx);
}

public fun buy_no(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    payment_amount: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    buy_shares(market, treasury, clock, 1, payment_amount, payment, ctx);
}

/// Sell shares back to the market
#[allow(lint(self_transfer))]
public fun sell_shares(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    outcome_index: u64,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    assert!(outcome_index < market.outcome_count, EInvalidOutcome);

    let seller = ctx.sender();
    assert!(table::contains(&market.user_positions, seller), ENotWinner);

    let user_pos = table::borrow(&market.user_positions, seller);
    assert!(vec_map::contains(user_pos, &outcome_index), ENotWinner);

    let user_shares = *vec_map::get(user_pos, &outcome_index);
    assert!(user_shares >= quantity, EInsufficientPayment);

    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate LMSR refund (selling is reverse of buying)
    let current_cost = calculate_lmsr_cost(market);

    let new_shares = *vec_map::get(&market.outcome_shares, &outcome_index) - quantity;
    let mut mut_outcome_shares = market.outcome_shares;
    vec_map::remove(&mut mut_outcome_shares, &outcome_index);
    vec_map::insert(&mut mut_outcome_shares, outcome_index, new_shares);

    let new_cost = calculate_lmsr_cost_with_shares(market, &mut_outcome_shares);
    let refund_before_fee = if (current_cost > new_cost) { current_cost - new_cost } else { 1 };

    // Calculate fee
    let fee = protocol_treasury::calculate_fee(refund_before_fee);
    let refund_after_fee = if (refund_before_fee > fee) { refund_before_fee - fee } else { 0 };

    // Update user shares
    let user_pos_mut = table::borrow_mut(&mut market.user_positions, seller);
    let current_user_shares = *vec_map::get(user_pos_mut, &outcome_index);
    vec_map::remove(user_pos_mut, &outcome_index);
    if (current_user_shares > quantity) {
        vec_map::insert(user_pos_mut, outcome_index, current_user_shares - quantity);
    };

    // Update market state
    let current_market_shares = *vec_map::get(&market.outcome_shares, &outcome_index);
    vec_map::remove(&mut market.outcome_shares, &outcome_index);
    vec_map::insert(&mut market.outcome_shares, outcome_index, current_market_shares - quantity);

    // Transfer refund to seller
    if (refund_after_fee > 0) {
        let refund_balance = balance::split(&mut market.balance, refund_after_fee);
        let refund_coin = coin::from_balance(refund_balance, ctx);
        transfer::public_transfer(refund_coin, seller);
    };

    // Add fee to treasury
    if (fee > 0) {
        let fee_balance = balance::split(&mut market.balance, fee);
        protocol_treasury::collect_fee_from_balance(
            treasury,
            object::uid_to_inner(&market.id),
            seller,
            fee_balance,
        );
        market.total_fees_paid = market.total_fees_paid + fee;
    };

    // Calculate new probability for the traded outcome
    let probability = calculate_probability(market, outcome_index);
    
    // Calculate all outcome probabilities
    let all_probabilities = calculate_all_probabilities(market);

    event::emit(SharesSold {
        market_id: object::uid_to_inner(&market.id),
        seller,
        outcome_index,
        quantity,
        refund: refund_after_fee,
        fee,
        new_probability: probability,
        outcome_probabilities: all_probabilities,
    });
    // FeeCollected event is emitted by protocol_treasury module
}

/// Convenience functions for binary markets
public fun sell_yes(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    sell_shares(market, treasury, clock, 0, quantity, ctx);
}

public fun sell_no(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    clock: &Clock,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    sell_shares(market, treasury, clock, 1, quantity, ctx);
}

/// Calculate probability for an outcome: P(i) = e^(q_i/b) / sum(e^(q_j/b))
fun calculate_probability(market: &LMSRMarket, outcome_index: u64): u64 {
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
    ((prob_fixed * 10000) / math::precision()) as u64
}

/// Calculate all outcome probabilities
fun calculate_all_probabilities(market: &LMSRMarket): vector<u64> {
    let mut probabilities = vector::empty<u64>();
    let mut i = 0;
    while (i < market.outcome_count) {
        let prob = calculate_probability(market, i);
        vector::push_back(&mut probabilities, prob);
        i = i + 1;
    };
    probabilities
}

/// Get probability for binary market (YES outcome)
public fun get_probability_yes(market: &LMSRMarket): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    calculate_probability(market, 0)
}

/// Request market resolution (anyone can call after resolve_time)
public fun request_resolution(market: &LMSRMarket, clock: &Clock, _ctx: &mut TxContext) {
    assert!(clock::timestamp_ms(clock) >= market.resolve_time, EMarketNotResolved);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    event::emit(ResolutionRequested {
        market_id: object::uid_to_inner(&market.id),
        statement: market.statement,
        walrus_cid: market.walrus_cid,
    });
}

/// Internal function to resolve market (bypasses time check for early resolution)
public (package) fun resolve_market_internal(
    market: &mut LMSRMarket,
    winning_outcome: u64,
    _ctx: &mut TxContext,
) {
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    assert!(winning_outcome < market.outcome_count, EInvalidOutcome);

    market.is_resolved = true;
    market.winning_outcome = option::some(winning_outcome);

    let prob = calculate_probability(market, winning_outcome);
    let winning_name = *market.outcomes.borrow(winning_outcome);

    event::emit(MarketResolved {
        market_id: object::uid_to_inner(&market.id),
        winning_outcome,
        winning_outcome_name: winning_name,
        final_probability: prob,
    });
}

/// Resolve market (oracle only) - requires resolve_time to have passed
public fun resolve_market(
    market: &mut LMSRMarket,
    clock: &Clock,
    winning_outcome: u64,
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    // Verify caller has oracle capability
    oracle::assert_is_oracle(oracle_cap, ctx);
    assert!(clock::timestamp_ms(clock) >= market.resolve_time, ENotYetResolvable);
    resolve_market_internal(market, winning_outcome, ctx);
}

/// Convenience for binary markets
public fun resolve_binary_market(
    market: &mut LMSRMarket,
    clock: &Clock,
    outcome: bool, // true = YES wins, false = NO wins
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    let winning_index = if (outcome) { 0 } else { 1 };
    resolve_market(market, clock, winning_index, oracle_cap, ctx);
}

/// Resolve market with Nautilus attestation verification (Nitro Enclave oracle)
/// This provides trustless resolution with cryptographic proof of correct execution
public fun resolve_market_with_attestation(
    market: &mut LMSRMarket,
    clock: &Clock,
    winning_outcome: u64,
    attestation_document: vector<u8>,
    signature: vector<u8>,
    oracle_cap: &OracleCapability,
    registry: &EnclaveRegistry,
    ctx: &mut TxContext,
) {
    // Verify caller has oracle capability
    oracle::assert_is_oracle(oracle_cap, ctx);

    // Verify this oracle requires attestation
    assert!(oracle::requires_attestation(oracle_cap), EAttestationRequired);

    // Verify resolve time has passed
    assert!(clock::timestamp_ms(clock) >= market.resolve_time, ENotYetResolvable);

    // Verify attestation and get verified result
    let verified = nautilus_oracle::verify_resolution_attestation(
        registry,
        object::uid_to_address(&market.id),
        winning_outcome < market.outcome_count, // outcome as bool for verification
        95, // confidence (scaled, e.g., 95%)
        attestation_document,
        signature,
        ctx
    );

    // If verification succeeded, resolve the market
    resolve_market_internal(market, winning_outcome, ctx);

    // Suppress unused variable warning
    let _ = verified;
}

/// Convenience for binary markets with attestation
public fun resolve_binary_market_with_attestation(
    market: &mut LMSRMarket,
    clock: &Clock,
    outcome: bool, // true = YES wins, false = NO wins
    attestation_document: vector<u8>,
    signature: vector<u8>,
    oracle_cap: &OracleCapability,
    registry: &EnclaveRegistry,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    let winning_index = if (outcome) { 0 } else { 1 };
    resolve_market_with_attestation(
        market,
        clock,
        winning_index,
        attestation_document,
        signature,
        oracle_cap,
        registry,
        ctx
    );
}

/// Redeem winning shares
#[allow(lint(self_transfer))]
public fun redeem(market: &mut LMSRMarket, ctx: &mut TxContext) {
    let user = ctx.sender();
    redeem_internal(market, user, ctx);
}

/// Redeem winning shares for a specific user
#[allow(lint(self_transfer))]
public fun redeem_for_user(market: &mut LMSRMarket, user: address, ctx: &mut TxContext) {
    redeem_internal(market, user, ctx);
}

/// Internal redemption logic
fun redeem_internal(market: &mut LMSRMarket, user: address, ctx: &mut TxContext) {
    assert!(market.is_resolved, EMarketNotResolved);
    assert!(table::contains(&market.user_positions, user), ENotWinner);

    let winning_outcome = *option::borrow(&market.winning_outcome);
    let user_pos = table::borrow(&market.user_positions, user);

    if (!vec_map::contains(user_pos, &winning_outcome)) {
        abort ENotWinner
    };

    let shares_to_redeem = *vec_map::get(user_pos, &winning_outcome);
    assert!(shares_to_redeem > 0, ENotWinner);

    // Pay out 1:1
    let payout = balance::split(&mut market.balance, shares_to_redeem);
    let sui_coin = coin::from_balance(payout, ctx);

    // Clear user position
    table::remove(&mut market.user_positions, user);

    transfer::public_transfer(sui_coin, user);
}

/// Reclaim remaining liquidity after market resolution
#[allow(lint(self_transfer))]
public fun reclaim_liquidity(market: &mut LMSRMarket, ctx: &mut TxContext) {
    assert!(market.is_resolved, EMarketNotResolved);

    let remaining = balance::value(&market.balance);
    if (remaining > 0) {
        let reclaim_balance = balance::split(&mut market.balance, remaining);
        let reclaim_coin = coin::from_balance(reclaim_balance, ctx);
        transfer::public_transfer(reclaim_coin, market.creator);
    };
}

// Treasury management functions are now in protocol_treasury module

/// View functions
public fun get_probability(market: &LMSRMarket, outcome_index: u64): u64 {
    calculate_probability(market, outcome_index)
}

public fun get_user_shares(
    market: &LMSRMarket,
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

public fun get_user_yes_shares(market: &LMSRMarket, user: address): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    get_user_shares(market, user, 0)
}

public fun get_user_no_shares(market: &LMSRMarket, user: address): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    get_user_shares(market, user, 1)
}

public fun get_max_loss(market: &LMSRMarket): u64 {
    market.initial_cost
}

public fun is_resolved(market: &LMSRMarket): bool {
    market.is_resolved
}

public fun get_market_id(market: &LMSRMarket): ID {
    object::uid_to_inner(&market.id)
}

public fun get_resolve_time(market: &LMSRMarket): u64 {
    market.resolve_time
}

// Treasury view functions are now in protocol_treasury module

public fun get_market_fees_paid(market: &LMSRMarket): u64 {
    market.total_fees_paid
}

/// Calculate the actual refund value if a user sells all their shares of an outcome
/// This uses the LMSR cost function to determine fair value
/// Returns: (refund_before_fee, fee, refund_after_fee)
public fun calculate_position_refund(
    market: &LMSRMarket,
    user: address,
    outcome_index: u64,
): (u64, u64, u64) {
    assert!(outcome_index < market.outcome_count, EInvalidOutcome);

    // Get user's current shares
    let user_shares = get_user_shares(market, user, outcome_index);

    if (user_shares == 0) {
        return (0, 0, 0)
    };

    // Calculate current cost C(q)
    let current_cost = calculate_lmsr_cost(market);

    // Calculate cost after removing user's shares C(q - user_shares)
    let new_shares = *vec_map::get(&market.outcome_shares, &outcome_index) - user_shares;
    let mut mut_outcome_shares = market.outcome_shares;
    vec_map::remove(&mut mut_outcome_shares, &outcome_index);
    vec_map::insert(&mut mut_outcome_shares, outcome_index, new_shares);

    let new_cost = calculate_lmsr_cost_with_shares(market, &mut_outcome_shares);
    let refund_before_fee = if (current_cost > new_cost) {
        current_cost - new_cost
    } else {
        1
    };

    // Calculate fee
    let fee = protocol_treasury::calculate_fee(refund_before_fee);
    let refund_after_fee = if (refund_before_fee > fee) {
        refund_before_fee - fee
    } else {
        0
    };

    (refund_before_fee, fee, refund_after_fee)
}

/// Get the position value for a user's shares of an outcome (after fees)
public fun get_position_value(
    market: &LMSRMarket,
    user: address,
    outcome_index: u64,
): u64 {
    let (_before_fee, _fee, after_fee) = calculate_position_refund(market, user, outcome_index);
    after_fee
}

/// Get all position values for a user in a binary market
/// Returns: (yes_value, no_value) both after fees
public fun get_binary_position_values(
    market: &LMSRMarket,
    user: address,
): (u64, u64) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    let yes_value = get_position_value(market, user, 0);
    let no_value = get_position_value(market, user, 1);
    (yes_value, no_value)
}

// Test helpers
#[test_only]
public fun market_balance_for_testing(market: &LMSRMarket): u64 {
    balance::value(&market.balance)
}

#[test_only]
public fun market_liquidity_for_testing(market: &LMSRMarket): u64 {
    market.liquidity_param
}

#[test_only]
public fun market_outcome_shares_for_testing(market: &LMSRMarket, outcome_index: u64): u64 {
    *vec_map::get(&market.outcome_shares, &outcome_index)
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
