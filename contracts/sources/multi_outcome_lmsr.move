/// Multi-Outcome LMSR Market Module
/// Supports N outcomes instead of just binary YES/NO
/// Uses LMSR (Logarithmic Market Scoring Rule) for N outcomes
module aletheia::multi_outcome_lmsr;

use sui::coin::{Self, Coin};
use sui::balance::{Self, Balance};
use sui::sui::SUI;
use sui::table::{Self, Table};
use sui::vec_map::{Self, VecMap};
use sui::event;
use std::string::String;
use aletheia::math;

// Error codes
const EMarketClosed: u64 = 1;
const EMarketResolved: u64 = 2;
const EInsufficientPayment: u64 = 3;
const EUnauthorized: u64 = 4;
const EInvalidOutcome: u64 = 5;
const EMarketNotResolved: u64 = 6;
const ENotYetResolvable: u64 = 7;
const EInvalidOutcomeCount: u64 = 8;

/// Admin capability for creating restricted market types
public struct AdminCap has key, store {
    id: UID,
}

/// Multi-outcome LMSR market
public struct MultiOutcomeLMSRMarket has key, store {
    id: UID,
    statement: String,
    outcomes: vector<String>, // List of possible outcomes (e.g., ["<$95k", "$95k-$100k", ">$100k"])
    outcome_count: u64,
    creator: address,
    close_time: u64,
    resolve_time: u64,
    evidence_blob_id: String,
    liquidity_param: u64, // b parameter for LMSR

    // LMSR state: q[i] = shares sold for outcome i
    outcome_shares: VecMap<u64, u64>, // outcome_index -> shares_sold

    // User positions: user -> (outcome_index -> shares_owned)
    user_positions: Table<address, VecMap<u64, u64>>,

    // Market state
    total_subsidy: Balance<SUI>,
    collected_fees: Balance<SUI>,
    is_resolved: bool,
    winning_outcome: Option<u64>, // Index of winning outcome

    // Market type
    market_type: String, // "general", "price_prediction", "media_verification"

    created_at: u64,
}

/// Market created event
public struct MultiOutcomeMarketCreated has copy, drop {
    market_id: ID,
    statement: String,
    outcomes: vector<String>,
    outcome_count: u64,
    creator: address,
    close_time: u64,
    resolve_time: u64,
    liquidity_param: u64,
    market_type: String,
}

/// Share purchase event
public struct SharePurchased has copy, drop {
    market_id: ID,
    buyer: address,
    outcome_index: u64,
    shares: u64,
    cost: u64,
    new_probability: u64, // probability * 10000 (e.g., 2500 = 25%)
}

/// Market resolved event
public struct MarketResolved has copy, drop {
    market_id: ID,
    winning_outcome: u64,
    timestamp: u64,
}

/// Initialize module - create admin capability
fun init(ctx: &mut TxContext) {
    let admin_cap = AdminCap {
        id: object::new(ctx),
    };
    transfer::transfer(admin_cap, ctx.sender());
}

/// Create a multi-outcome market (requires admin for certain types)
public fun create_market(
    statement: String,
    outcomes: vector<String>,
    close_time: u64,
    resolve_time: u64,
    evidence_blob_id: String,
    liquidity_param: u64,
    market_type: String,
    initial_funding: Coin<SUI>,
    _admin_cap: &AdminCap, // Require admin cap for now
    ctx: &mut TxContext,
) {
    let outcome_count = outcomes.length();

    // Validate outcome count (2-10 outcomes supported)
    assert!(outcome_count >= 2 && outcome_count <= 10, EInvalidOutcomeCount);

    // Initialize outcome shares (all start at 0)
    let mut outcome_shares = vec_map::empty<u64, u64>();
    let mut i = 0;
    while (i < outcome_count) {
        vec_map::insert(&mut outcome_shares, i, 0);
        i = i + 1;
    };

    let market = MultiOutcomeLMSRMarket {
        id: object::new(ctx),
        statement,
        outcomes,
        outcome_count,
        creator: ctx.sender(),
        close_time,
        resolve_time,
        evidence_blob_id,
        liquidity_param,
        outcome_shares,
        user_positions: table::new(ctx),
        total_subsidy: coin::into_balance(initial_funding),
        collected_fees: balance::zero(),
        is_resolved: false,
        winning_outcome: option::none(),
        market_type,
        created_at: ctx.epoch_timestamp_ms(),
    };

    let market_id = object::id(&market);

    event::emit(MultiOutcomeMarketCreated {
        market_id,
        statement: market.statement,
        outcomes: market.outcomes,
        outcome_count: market.outcome_count,
        creator: market.creator,
        close_time: market.close_time,
        resolve_time: market.resolve_time,
        liquidity_param: market.liquidity_param,
        market_type: market.market_type,
    });

    transfer::share_object(market);
}

/// Buy shares for a specific outcome
public fun buy_shares(
    market: &mut MultiOutcomeLMSRMarket,
    outcome_index: u64,
    shares_to_buy: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    // Validate market is open
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketResolved);
    assert!(outcome_index < market.outcome_count, EInvalidOutcome);

    // Calculate cost using LMSR
    let cost = calculate_cost_for_shares(market, outcome_index, shares_to_buy);

    // Add 0.3% fee
    let fee = (cost * 3) / 1000;
    let total_cost = cost + fee;

    // Verify payment
    let payment_amount = coin::value(&payment);
    assert!(payment_amount >= total_cost, EInsufficientPayment);

    // Take payment
    let mut payment_balance = coin::into_balance(payment);
    let cost_balance = balance::split(&mut payment_balance, cost);
    let fee_balance = balance::split(&mut payment_balance, fee);

    // Add cost to subsidy, fee to collected fees
    balance::join(&mut market.total_subsidy, cost_balance);
    balance::join(&mut market.collected_fees, fee_balance);

    // Return change if any
    if (balance::value(&payment_balance) > 0) {
        let change = coin::from_balance(payment_balance, ctx);
        transfer::public_transfer(change, ctx.sender());
    } else {
        balance::destroy_zero(payment_balance);
    };

    // Update outcome shares
    let current_shares = *vec_map::get(&market.outcome_shares, &outcome_index);
    vec_map::remove(&mut market.outcome_shares, &outcome_index);
    vec_map::insert(&mut market.outcome_shares, outcome_index, current_shares + shares_to_buy);

    // Update user position
    let user = ctx.sender();
    if (!table::contains(&market.user_positions, user)) {
        table::add(&mut market.user_positions, user, vec_map::empty());
    };

    let user_pos = table::borrow_mut(&mut market.user_positions, user);
    if (vec_map::contains(user_pos, &outcome_index)) {
        let current_user_shares = *vec_map::get(user_pos, &outcome_index);
        vec_map::remove(user_pos, &outcome_index);
        vec_map::insert(user_pos, outcome_index, current_user_shares + shares_to_buy);
    } else {
        vec_map::insert(user_pos, outcome_index, shares_to_buy);
    };

    // Calculate new probability
    let probability = calculate_probability(market, outcome_index);

    event::emit(SharePurchased {
        market_id: object::id(market),
        buyer: user,
        outcome_index,
        shares: shares_to_buy,
        cost: total_cost,
        new_probability: probability,
    });
}

/// Calculate cost for buying shares of a specific outcome
fun calculate_cost_for_shares(
    market: &MultiOutcomeLMSRMarket,
    outcome_index: u64,
    shares: u64,
): u64 {
    // LMSR cost function: C(q) = b * ln(sum(e^(q_i/b)))
    // Cost = C(q + shares) - C(q)

    let b = market.liquidity_param;

    // Calculate C(q) - current cost
    let current_cost = calculate_lmsr_cost(market, b);

    // Calculate C(q + shares) - cost after buying
    let new_shares = *vec_map::get(&market.outcome_shares, &outcome_index) + shares;
    let mut mut_outcome_shares = market.outcome_shares; // Copy for calculation
    vec_map::remove(&mut mut_outcome_shares, &outcome_index);
    vec_map::insert(&mut mut_outcome_shares, outcome_index, new_shares);

    let temp_market = market; // Use existing market structure
    let new_cost = calculate_lmsr_cost_with_shares(temp_market, b, &mut_outcome_shares);

    new_cost - current_cost
}

/// Calculate LMSR cost: C(q) = b * ln(sum(e^(q_i/b)))
fun calculate_lmsr_cost(market: &MultiOutcomeLMSRMarket, b: u64): u64 {
    calculate_lmsr_cost_with_shares(market, b, &market.outcome_shares)
}

fun calculate_lmsr_cost_with_shares(
    market: &MultiOutcomeLMSRMarket,
    b: u64,
    shares: &VecMap<u64, u64>,
): u64 {
    // sum(e^(q_i/b))
    // Convert to fixed-point for calculations
    let b_fixed = math::to_fixed_from_mist(b);
    let mut sum_exp = 0u128;
    let mut i = 0;

    while (i < market.outcome_count) {
        let q_i = *vec_map::get(shares, &i);
        // Convert q_i to fixed-point
        let q_i_fixed = math::to_fixed_from_mist(q_i);
        // Calculate q_i/b in fixed-point
        let q_i_over_b = math::fp_div(q_i_fixed, b_fixed);
        // e^(q_i/b) using fixed-point math
        let exp_val = math::exp(q_i_over_b);
        sum_exp = sum_exp + exp_val;
        i = i + 1;
    };

    // b * ln(sum_exp)
    let ln_sum = math::ln(sum_exp);
    let result_fixed = math::fp_mul(b_fixed, ln_sum);
    // Convert back to MIST
    math::from_fixed_to_mist(result_fixed)
}

/// Calculate probability for an outcome: P(i) = e^(q_i/b) / sum(e^(q_j/b))
fun calculate_probability(market: &MultiOutcomeLMSRMarket, outcome_index: u64): u64 {
    let b = market.liquidity_param;
    let q_i = *vec_map::get(&market.outcome_shares, &outcome_index);

    // Convert to fixed-point for calculations
    let b_fixed = math::to_fixed_from_mist(b);
    let q_i_fixed = math::to_fixed_from_mist(q_i);
    
    // Calculate q_i/b in fixed-point
    let q_i_over_b = math::fp_div(q_i_fixed, b_fixed);
    // Calculate e^(q_i/b)
    let exp_qi = math::exp(q_i_over_b);

    // Calculate sum(e^(q_j/b))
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

    // P(i) = exp_qi / sum_exp, return as probability * 10000
    // Use fixed-point division
    let prob_fixed = math::fp_div(exp_qi, sum_exp);
    // Convert to percentage * 10000 (0.5 = 5000)
    math::from_fixed((prob_fixed * 10000) / math::precision())
}

/// Resolve market with winning outcome
public fun resolve_market(
    market: &mut MultiOutcomeLMSRMarket,
    winning_outcome: u64,
    _admin_cap: &AdminCap, // Only admin can resolve
    ctx: &mut TxContext,
) {
    assert!(!market.is_resolved, EMarketResolved);
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, ENotYetResolvable);
    assert!(winning_outcome < market.outcome_count, EInvalidOutcome);

    market.is_resolved = true;
    market.winning_outcome = option::some(winning_outcome);

    event::emit(MarketResolved {
        market_id: object::id(market),
        winning_outcome,
        timestamp: ctx.epoch_timestamp_ms(),
    });
}

/// Redeem winning shares
public fun redeem_shares(
    market: &mut MultiOutcomeLMSRMarket,
    ctx: &mut TxContext,
) {
    assert!(market.is_resolved, EMarketNotResolved);

    let user = ctx.sender();
    assert!(table::contains(&market.user_positions, user), EUnauthorized);

    let winning_outcome = *option::borrow(&market.winning_outcome);
    let user_pos = table::borrow(&market.user_positions, user);

    if (vec_map::contains(user_pos, &winning_outcome)) {
        let winning_shares = *vec_map::get(user_pos, &winning_outcome);

        if (winning_shares > 0) {
            // Pay out 1 SUI per winning share
            let payout = winning_shares * 1_000_000_000; // Convert to mist
            let payout_balance = balance::split(&mut market.total_subsidy, payout);
            let payout_coin = coin::from_balance(payout_balance, ctx);

            transfer::public_transfer(payout_coin, user);

            // Clear user position
            table::remove(&mut market.user_positions, user);
        };
    };
}

/// Get probability for an outcome (public view function)
public fun get_probability(market: &MultiOutcomeLMSRMarket, outcome_index: u64): u64 {
    calculate_probability(market, outcome_index)
}

/// Get user shares for an outcome
public fun get_user_shares(
    market: &MultiOutcomeLMSRMarket,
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

// Test helper
#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
