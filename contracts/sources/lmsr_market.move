/// Unified LMSR Prediction Market
/// Supports both binary (YES/NO) and multi-outcome (N outcomes) markets
/// Uses Logarithmic Market Scoring Rule (LMSR) for automated market making
module aletheia::lmsr_market;

use aletheia::math;
use std::string::String;
use sui::balance::{Self, Balance};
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
const ENotAdmin: u64 = 6;
const EInsufficientFees: u64 = 7;
const EInsufficientFunding: u64 = 8;
const EInvalidLiquidityParam: u64 = 9;
const ETradeTooSmall: u64 = 10;
const EInvalidOutcome: u64 = 11;
const EInvalidOutcomeCount: u64 = 12;
const ENotYetResolvable: u64 = 13;

// Fee configuration (in basis points: 30 = 0.3%)
const TRADING_FEE_BPS: u64 = 30;

// Market parameter limits (in MIST)
const MIN_LIQUIDITY_PARAM: u64 = 1_000_000; // 0.001 SUI minimum
const MAX_LIQUIDITY_PARAM: u64 = 10_000_000_000_000; // 10,000 SUI maximum
const MIN_TRADE_QUANTITY: u64 = 1_000_000; // 0.001 SUI minimum trade size

/// Protocol treasury for collecting trading fees
public struct ProtocolTreasury has key {
    id: UID,
    balance: Balance<SUI>,
    total_fees_collected: u64,
    admin: address,
}

/// Admin capability for managing protocol fees
public struct AdminCap has key, store {
    id: UID,
}

/// Oracle capability for market resolution
public struct OracleCapability has key, store {
    id: UID,
}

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
}

public struct SharesPurchased has copy, drop {
    market_id: ID,
    buyer: address,
    outcome_index: u64,
    quantity: u64,
    cost: u64,
    fee: u64,
    new_probability: u64, // in basis points
}

public struct SharesSold has copy, drop {
    market_id: ID,
    seller: address,
    outcome_index: u64,
    quantity: u64,
    refund: u64,
    fee: u64,
    new_probability: u64,
}

public struct FeeCollected has copy, drop {
    market_id: ID,
    trader: address,
    fee_amount: u64,
    total_market_fees: u64,
}

public struct FeesWithdrawn has copy, drop {
    admin: address,
    amount: u64,
    remaining_balance: u64,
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

/// Initialize module and create capabilities
fun init(ctx: &mut TxContext) {
    let sender = ctx.sender();

    // Create and share protocol treasury
    let treasury = ProtocolTreasury {
        id: object::new(ctx),
        balance: balance::zero(),
        total_fees_collected: 0,
        admin: sender,
    };
    transfer::share_object(treasury);

    // Transfer oracle capability to deployer
    transfer::public_transfer(
        OracleCapability {
            id: object::new(ctx),
        },
        sender,
    );

    // Transfer admin capability to deployer
    transfer::public_transfer(
        AdminCap {
            id: object::new(ctx),
        },
        sender,
    );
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

/// Calculate trading fee from a price
fun calculate_fee(price: u64): u64 {
    let price_u128 = (price as u128);
    let fee_bps_u128 = (TRADING_FEE_BPS as u128);
    let fee_u128 = (price_u128 * fee_bps_u128) / 10000;
    (fee_u128 as u64)
}

/// Calculate initial cost: C(0,0,...,0) = b * ln(N)
fun calculate_initial_cost(b_mist: u64, n: u64): u64 {
    let b_fixed = math::to_fixed_from_mist(b_mist);
    let n_fixed = math::to_fixed((n as u128));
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

/// Buy shares for a specific outcome
public fun buy_shares(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    outcome_index: u64,
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    assert!(outcome_index < market.outcome_count, EInvalidOutcome);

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
    let fee = calculate_fee(price);
    let total_cost = price + fee;

    // Check payment
    let payment_amount = coin::value(&payment);
    assert!(payment_amount >= total_cost, EInsufficientPayment);

    // Process payment
    let mut payment_balance = coin::into_balance(payment);
    let fee_balance = balance::split(&mut payment_balance, fee);
    balance::join(&mut market.balance, payment_balance);
    balance::join(&mut treasury.balance, fee_balance);
    treasury.total_fees_collected = treasury.total_fees_collected + fee;
    market.total_fees_paid = market.total_fees_paid + fee;

    // Update outcome shares
    let current_shares = *vec_map::get(&market.outcome_shares, &outcome_index);
    vec_map::remove(&mut market.outcome_shares, &outcome_index);
    vec_map::insert(&mut market.outcome_shares, outcome_index, current_shares + quantity);

    // Update user position
    let buyer = ctx.sender();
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

    // Calculate new probability
    let probability = calculate_probability(market, outcome_index);

    event::emit(SharesPurchased {
        market_id: object::uid_to_inner(&market.id),
        buyer,
        outcome_index,
        quantity,
        cost: price,
        fee,
        new_probability: probability,
    });

    event::emit(FeeCollected {
        market_id: object::uid_to_inner(&market.id),
        trader: buyer,
        fee_amount: fee,
        total_market_fees: market.total_fees_paid,
    });
}

/// Convenience functions for binary markets
public fun buy_yes(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    buy_shares(market, treasury, 0, quantity, payment, ctx);
}

public fun buy_no(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    buy_shares(market, treasury, 1, quantity, payment, ctx);
}

/// Sell shares back to the market
public fun sell_shares(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    outcome_index: u64,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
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
    let fee = calculate_fee(refund_before_fee);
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
        balance::join(&mut treasury.balance, fee_balance);
        treasury.total_fees_collected = treasury.total_fees_collected + fee;
        market.total_fees_paid = market.total_fees_paid + fee;
    };

    // Calculate new probability
    let probability = calculate_probability(market, outcome_index);

    event::emit(SharesSold {
        market_id: object::uid_to_inner(&market.id),
        seller,
        outcome_index,
        quantity,
        refund: refund_after_fee,
        fee,
        new_probability: probability,
    });

    if (fee > 0) {
        event::emit(FeeCollected {
            market_id: object::uid_to_inner(&market.id),
            trader: seller,
            fee_amount: fee,
            total_market_fees: market.total_fees_paid,
        });
    };
}

/// Convenience functions for binary markets
public fun sell_yes(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    sell_shares(market, treasury, 0, quantity, ctx);
}

public fun sell_no(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    sell_shares(market, treasury, 1, quantity, ctx);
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
    math::from_fixed((prob_fixed * 10000) / math::precision())
}

/// Get probability for binary market (YES outcome)
public fun get_probability_yes(market: &LMSRMarket): u64 {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    calculate_probability(market, 0)
}

/// Request market resolution (anyone can call after resolve_time)
public fun request_resolution(market: &LMSRMarket, ctx: &mut TxContext) {
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, EMarketNotResolved);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    event::emit(ResolutionRequested {
        market_id: object::uid_to_inner(&market.id),
        statement: market.statement,
        walrus_cid: market.walrus_cid,
    });
}

/// Internal function to resolve market (bypasses time check for early resolution)
public fun resolve_market_internal(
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
    winning_outcome: u64,
    _oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, ENotYetResolvable);
    resolve_market_internal(market, winning_outcome, ctx);
}

/// Convenience for binary markets
public fun resolve_binary_market(
    market: &mut LMSRMarket,
    outcome: bool, // true = YES wins, false = NO wins
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    assert!(market.outcome_count == 2, EInvalidOutcome);
    let winning_index = if (outcome) { 0 } else { 1 };
    resolve_market(market, winning_index, oracle_cap, ctx);
}

/// Redeem winning shares
#[allow(lint(self_transfer))]
public fun redeem(market: &mut LMSRMarket, ctx: &mut TxContext) {
    let user = ctx.sender();
    redeem_internal(market, user, ctx);
}

/// Redeem winning shares for a specific user
#[allow(lint(self_transfer))]
pub fun redeem_for_user(market: &mut LMSRMarket, user: address, ctx: &mut TxContext) {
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

/// Withdraw protocol fees (admin only)
#[allow(lint(self_transfer))]
public fun withdraw_fees(
    treasury: &mut ProtocolTreasury,
    _admin_cap: &AdminCap,
    amount: u64,
    ctx: &mut TxContext,
) {
    let available = balance::value(&treasury.balance);
    assert!(amount <= available, EInsufficientFees);

    let withdrawal = balance::split(&mut treasury.balance, amount);
    let withdrawal_coin = coin::from_balance(withdrawal, ctx);

    let recipient = ctx.sender();
    transfer::public_transfer(withdrawal_coin, recipient);

    event::emit(FeesWithdrawn {
        admin: recipient,
        amount,
        remaining_balance: balance::value(&treasury.balance),
    });
}

/// Withdraw all protocol fees (admin only)
#[allow(lint(self_transfer))]
public fun withdraw_all_fees(
    treasury: &mut ProtocolTreasury,
    admin_cap: &AdminCap,
    ctx: &mut TxContext,
) {
    let amount = balance::value(&treasury.balance);
    if (amount > 0) {
        withdraw_fees(treasury, admin_cap, amount, ctx);
    };
}

/// Update treasury admin (current admin only)
public fun update_treasury_admin(
    treasury: &mut ProtocolTreasury,
    _admin_cap: &AdminCap,
    new_admin: address,
    ctx: &TxContext,
) {
    assert!(treasury.admin == ctx.sender(), ENotAdmin);
    treasury.admin = new_admin;
}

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

public fun get_treasury_balance(treasury: &ProtocolTreasury): u64 {
    balance::value(&treasury.balance)
}

public fun get_total_fees_collected(treasury: &ProtocolTreasury): u64 {
    treasury.total_fees_collected
}

public fun get_treasury_admin(treasury: &ProtocolTreasury): address {
    treasury.admin
}

public fun get_market_fees_paid(market: &LMSRMarket): u64 {
    market.total_fees_paid
}

// Test helpers
#[test_only]
public fun create_oracle_capability_for_testing(ctx: &mut TxContext): OracleCapability {
    OracleCapability {
        id: object::new(ctx),
    }
}

#[test_only]
public fun destroy_oracle_capability_for_testing(cap: OracleCapability) {
    let OracleCapability { id } = cap;
    object::delete(id);
}

#[test_only]
public fun share_treasury_for_testing(treasury: ProtocolTreasury) {
    transfer::share_object(treasury);
}

#[test_only]
public fun market_balance_for_testing(market: &LMSRMarket): u64 {
    balance::value(&market.balance)
}

#[test_only]
public fun treasury_balance_for_testing(treasury: &ProtocolTreasury): u64 {
    balance::value(&treasury.balance)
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
public fun create_treasury_for_testing(ctx: &mut TxContext): ProtocolTreasury {
    ProtocolTreasury {
        id: object::new(ctx),
        balance: balance::zero(),
        total_fees_collected: 0,
        admin: ctx.sender(),
    }
}
