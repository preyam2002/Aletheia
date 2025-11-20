/// Simplified LMSR Prediction Market (Standalone Demo)
/// This is a complete, working example showing how LMSR works
module aletheia::lmsr_simple;

use aletheia::math;
use std::string::String;
use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;
use sui::table::{Self, Table};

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

// Fee configuration (in basis points: 30 = 0.3%)
const TRADING_FEE_BPS: u64 = 30; // 0.3% trading fee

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

/// Simple LMSR Market - tracks shares in tables instead of minting tokens
public struct SimpleLMSRMarket has key {
    id: UID,
    statement: String,
    creator: address,
    created_at: u64,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String, // Evidence blob ID on Walrus
    // LMSR parameters
    liquidity_param: u64, // 'b' - larger = more liquidity, more subsidy needed
    q_yes: u64, // Total YES shares sold
    q_no: u64, // Total NO shares sold
    // User balances
    yes_shares: Table<address, u64>,
    no_shares: Table<address, u64>,
    // SUI balance
    balance: Balance<SUI>,
    initial_cost: u64,
    // Fee tracking
    total_fees_paid: u64, // Total fees collected from this market
    // Resolution
    is_resolved: bool,
    outcome: Option<bool>,
}

// Events
public struct MarketCreated has copy, drop {
    market_id: ID,
    statement: String,
    liquidity_param: u64,
    max_loss: u64, // b × ln(2)
}

public struct SharesPurchased has copy, drop {
    market_id: ID,
    buyer: address,
    side: bool, // true = YES, false = NO
    quantity: u64,
    cost: u64,
    fee: u64, // Fee collected from this trade
    new_probability: u64, // in basis points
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
    outcome: bool,
    final_yes_probability: u64,
}

/// Create LMSR market
/// liquidity_param (b) controls liquidity: larger b = more liquidity, less price impact
/// Max loss = b × ln(2) ≈ 0.693 × b
public fun create_market(
    statement: String,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    ctx: &mut TxContext,
) {
    // Validate liquidity parameter is within acceptable range
    assert!(liquidity_param >= MIN_LIQUIDITY_PARAM, EInvalidLiquidityParam);
    assert!(liquidity_param <= MAX_LIQUIDITY_PARAM, EInvalidLiquidityParam);
    
    // Calculate initial cost C(0,0) = b × ln(2)
    let initial_cost = calculate_cost(liquidity_param, 0, 0);
    
    // Validate that initial funding covers the base cost
    let funding_amount = coin::value(&initial_funding);
    assert!(funding_amount >= initial_cost, EInsufficientFunding);

    let market_uid = object::new(ctx);
    let market_id = object::uid_to_inner(&market_uid);

    let market = SimpleLMSRMarket {
        id: market_uid,
        statement,
        creator: ctx.sender(),
        created_at: ctx.epoch_timestamp_ms(),
        close_time,
        resolve_time,
        walrus_cid,
        liquidity_param,
        q_yes: 0,
        q_no: 0,
        yes_shares: table::new(ctx),
        no_shares: table::new(ctx),
        balance: coin::into_balance(initial_funding),
        initial_cost,
        total_fees_paid: 0,
        is_resolved: false,
        outcome: option::none(),
    };

    event::emit(MarketCreated {
        market_id,
        statement: market.statement,
        liquidity_param,
        max_loss: initial_cost,
    });

    transfer::share_object(market);
}

/// Calculate trading fee from a price
fun calculate_fee(price: u64): u64 {
    // Fee = price × TRADING_FEE_BPS / 10000
    // Using u128 to avoid overflow
    let price_u128 = (price as u128);
    let fee_bps_u128 = (TRADING_FEE_BPS as u128);
    let fee_u128 = (price_u128 * fee_bps_u128) / 10000;
    (fee_u128 as u64)
}

/// Calculate LMSR cost function: C(q_yes, q_no) = b × ln(e^(q_yes/b) + e^(q_no/b))
/// All parameters are in MIST, returns cost in MIST
fun calculate_cost(b_mist: u64, q_yes_mist: u64, q_no_mist: u64): u64 {
    let b_fixed = math::to_fixed_from_mist(b_mist);
    let q_yes_fixed = math::to_fixed_from_mist(q_yes_mist);
    let q_no_fixed = math::to_fixed_from_mist(q_no_mist);

    // q_yes/b and q_no/b
    let q_yes_over_b = math::fp_div(q_yes_fixed, b_fixed);
    let q_no_over_b = math::fp_div(q_no_fixed, b_fixed);

    // e^(q_yes/b) + e^(q_no/b)
    let exp_yes = math::exp(q_yes_over_b);
    let exp_no = math::exp(q_no_over_b);
    let sum = exp_yes + exp_no;

    // b × ln(sum)
    let ln_sum = math::ln(sum);
    let cost_fixed = math::fp_mul(b_fixed, ln_sum);

    math::from_fixed_to_mist(cost_fixed)
}

/// Buy YES shares
public fun buy_yes(
    market: &mut SimpleLMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    
    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000 // 0.1% of b
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate LMSR price
    let current_cost = calculate_cost(market.liquidity_param, market.q_yes, market.q_no);
    let new_cost = calculate_cost(market.liquidity_param, market.q_yes + quantity, market.q_no);
    let price = if (new_cost > current_cost) { new_cost - current_cost } else { 1 };

    // Calculate fee
    let fee = calculate_fee(price);
    let total_cost = price + fee;

    // Check payment covers price + fee
    let payment_amount = coin::value(&payment);
    assert!(payment_amount >= total_cost, EInsufficientPayment);

    // Split payment into price and fee
    let mut payment_balance = coin::into_balance(payment);
    let fee_balance = balance::split(&mut payment_balance, fee);

    // Add price to market balance
    balance::join(&mut market.balance, payment_balance);

    // Add fee to protocol treasury
    balance::join(&mut treasury.balance, fee_balance);
    treasury.total_fees_collected = treasury.total_fees_collected + fee;
    market.total_fees_paid = market.total_fees_paid + fee;

    // Update user shares
    let buyer = ctx.sender();
    if (!table::contains(&market.yes_shares, buyer)) {
        table::add(&mut market.yes_shares, buyer, 0);
    };
    let current_shares = table::borrow_mut(&mut market.yes_shares, buyer);
    *current_shares = *current_shares + quantity;

    // Update market state
    market.q_yes = market.q_yes + quantity;

    // Calculate new probability
    let prob = get_probability_yes(market);

    // Emit events
    event::emit(SharesPurchased {
        market_id: object::uid_to_inner(&market.id),
        buyer,
        side: true,
        quantity,
        cost: price,
        fee,
        new_probability: prob,
    });

    event::emit(FeeCollected {
        market_id: object::uid_to_inner(&market.id),
        trader: buyer,
        fee_amount: fee,
        total_market_fees: market.total_fees_paid,
    });
}

/// Buy NO shares
public fun buy_no(
    market: &mut SimpleLMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);
    
    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000 // 0.1% of b
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate LMSR price
    let current_cost = calculate_cost(market.liquidity_param, market.q_yes, market.q_no);
    let new_cost = calculate_cost(market.liquidity_param, market.q_yes, market.q_no + quantity);
    let price = if (new_cost > current_cost) { new_cost - current_cost } else { 1 };

    // Calculate fee
    let fee = calculate_fee(price);
    let total_cost = price + fee;

    // Check payment covers price + fee
    let payment_amount = coin::value(&payment);
    assert!(payment_amount >= total_cost, EInsufficientPayment);

    // Split payment into price and fee
    let mut payment_balance = coin::into_balance(payment);
    let fee_balance = balance::split(&mut payment_balance, fee);

    // Add price to market balance
    balance::join(&mut market.balance, payment_balance);

    // Add fee to protocol treasury
    balance::join(&mut treasury.balance, fee_balance);
    treasury.total_fees_collected = treasury.total_fees_collected + fee;
    market.total_fees_paid = market.total_fees_paid + fee;

    // Update user shares
    let buyer = ctx.sender();
    if (!table::contains(&market.no_shares, buyer)) {
        table::add(&mut market.no_shares, buyer, 0);
    };
    let current_shares = table::borrow_mut(&mut market.no_shares, buyer);
    *current_shares = *current_shares + quantity;

    // Update market state
    market.q_no = market.q_no + quantity;

    // Calculate new probability
    let prob = get_probability_yes(market);

    // Emit events
    event::emit(SharesPurchased {
        market_id: object::uid_to_inner(&market.id),
        buyer,
        side: false,
        quantity,
        cost: price,
        fee,
        new_probability: prob,
    });

    event::emit(FeeCollected {
        market_id: object::uid_to_inner(&market.id),
        trader: buyer,
        fee_amount: fee,
        total_market_fees: market.total_fees_paid,
    });
}

/// Sell YES shares back to the market
public fun sell_yes(
    market: &mut SimpleLMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    let seller = ctx.sender();

    // Check user has enough shares
    assert!(table::contains(&market.yes_shares, seller), ENotWinner);
    let user_shares = table::borrow(&market.yes_shares, seller);
    assert!(*user_shares >= quantity, EInsufficientPayment);

    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000 // 0.1% of b
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate LMSR refund (selling is reverse of buying)
    let current_cost = calculate_cost(market.liquidity_param, market.q_yes, market.q_no);
    let new_cost = calculate_cost(market.liquidity_param, market.q_yes - quantity, market.q_no);
    let refund_before_fee = if (current_cost > new_cost) { current_cost - new_cost } else { 1 };

    // Calculate fee (on the refund amount)
    let fee = calculate_fee(refund_before_fee);
    let refund_after_fee = if (refund_before_fee > fee) { refund_before_fee - fee } else { 0 };

    // Update user shares
    let current_shares = table::borrow_mut(&mut market.yes_shares, seller);
    *current_shares = *current_shares - quantity;

    // Update market state
    market.q_yes = market.q_yes - quantity;

    // Transfer refund to seller
    if (refund_after_fee > 0) {
        let refund_balance = balance::split(&mut market.balance, refund_after_fee);
        let refund_coin = coin::from_balance(refund_balance, ctx);
        transfer::public_transfer(refund_coin, seller);
    };

    // Add fee to protocol treasury
    if (fee > 0) {
        let fee_balance = balance::split(&mut market.balance, fee);
        balance::join(&mut treasury.balance, fee_balance);
        treasury.total_fees_collected = treasury.total_fees_collected + fee;
        market.total_fees_paid = market.total_fees_paid + fee;
    };

    // Calculate new probability
    let prob = get_probability_yes(market);

    // Emit events
    event::emit(SharesPurchased {
        market_id: object::uid_to_inner(&market.id),
        buyer: seller,
        side: true,
        quantity: quantity,
        cost: refund_after_fee, // Negative cost (refund)
        fee,
        new_probability: prob,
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

/// Sell NO shares back to the market
public fun sell_no(
    market: &mut SimpleLMSRMarket,
    treasury: &mut ProtocolTreasury,
    quantity: u64,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() < market.close_time, EMarketClosed);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    let seller = ctx.sender();

    // Check user has enough shares
    assert!(table::contains(&market.no_shares, seller), ENotWinner);
    let user_shares = table::borrow(&market.no_shares, seller);
    assert!(*user_shares >= quantity, EInsufficientPayment);

    // Validate minimum trade size
    let min_trade = if (market.liquidity_param / 1000 > MIN_TRADE_QUANTITY) {
        market.liquidity_param / 1000 // 0.1% of b
    } else {
        MIN_TRADE_QUANTITY
    };
    assert!(quantity >= min_trade, ETradeTooSmall);

    // Calculate LMSR refund (selling is reverse of buying)
    let current_cost = calculate_cost(market.liquidity_param, market.q_yes, market.q_no);
    let new_cost = calculate_cost(market.liquidity_param, market.q_yes, market.q_no - quantity);
    let refund_before_fee = if (current_cost > new_cost) { current_cost - new_cost } else { 1 };

    // Calculate fee (on the refund amount)
    let fee = calculate_fee(refund_before_fee);
    let refund_after_fee = if (refund_before_fee > fee) { refund_before_fee - fee } else { 0 };

    // Update user shares
    let current_shares = table::borrow_mut(&mut market.no_shares, seller);
    *current_shares = *current_shares - quantity;

    // Update market state
    market.q_no = market.q_no - quantity;

    // Transfer refund to seller
    if (refund_after_fee > 0) {
        let refund_balance = balance::split(&mut market.balance, refund_after_fee);
        let refund_coin = coin::from_balance(refund_balance, ctx);
        transfer::public_transfer(refund_coin, seller);
    };

    // Add fee to protocol treasury
    if (fee > 0) {
        let fee_balance = balance::split(&mut market.balance, fee);
        balance::join(&mut treasury.balance, fee_balance);
        treasury.total_fees_collected = treasury.total_fees_collected + fee;
        market.total_fees_paid = market.total_fees_paid + fee;
    };

    // Calculate new probability
    let prob = get_probability_yes(market);

    // Emit events
    event::emit(SharesPurchased {
        market_id: object::uid_to_inner(&market.id),
        buyer: seller,
        side: false,
        quantity: quantity,
        cost: refund_after_fee, // Negative cost (refund)
        fee,
        new_probability: prob,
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

/// Get YES probability (in basis points: 0-10000)
public fun get_probability_yes(market: &SimpleLMSRMarket): u64 {
    let b_fixed = math::to_fixed_from_mist(market.liquidity_param);
    let q_yes_fixed = math::to_fixed_from_mist(market.q_yes);
    let q_no_fixed = math::to_fixed_from_mist(market.q_no);

    // P(YES) = e^(q_yes/b) / (e^(q_yes/b) + e^(q_no/b))
    let q_yes_over_b = math::fp_div(q_yes_fixed, b_fixed);
    let q_no_over_b = math::fp_div(q_no_fixed, b_fixed);

    let exp_yes = math::exp(q_yes_over_b);
    let exp_no = math::exp(q_no_over_b);
    let denominator = exp_yes + exp_no;

    let probability = math::fp_div(exp_yes, denominator);

    // Convert to basis points
    let ten_thousand = math::to_fixed(10000);
    let price_bp = math::fp_mul(probability, ten_thousand);

    math::from_fixed(price_bp)
}

#[test]
fun test_calculate_cost_small_trade() {
    let b = 1000;
    let current = calculate_cost(b, 0, 0);
    let new_cost = calculate_cost(b, 10_000_000, 0); // 0.01 SUI in MIST
    assert!(new_cost > current, 0);
    // Ensure cost is within reasonable bounds (less than 1 SUI for this scenario)
    assert!(new_cost <= 1_000_000_000, 1);
}

/// Oracle capability for market resolution
public struct OracleCapability has key, store {
    id: UID,
}

/// Initialize module and create oracle capability, treasury, and admin cap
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

#[test_only]
/// Create oracle capability for testing (bypasses init function)
public fun create_oracle_capability_for_testing(ctx: &mut TxContext): OracleCapability {
    OracleCapability {
        id: object::new(ctx),
    }
}

#[test_only]
/// Destroy oracle capability for testing cleanup
public fun destroy_oracle_capability_for_testing(cap: OracleCapability) {
    let OracleCapability { id } = cap;
    object::delete(id);
}

#[test_only]
public fun share_treasury_for_testing(treasury: ProtocolTreasury) {
    transfer::share_object(treasury);
}

#[test_only]
public fun market_balance_for_testing(market: &SimpleLMSRMarket): u64 {
    balance::value(&market.balance)
}

#[test_only]
public fun treasury_balance_for_testing(treasury: &ProtocolTreasury): u64 {
    balance::value(&treasury.balance)
}

#[test_only]
public fun calculate_cost_for_testing(b: u64, q_yes: u64, q_no: u64): u64 {
    calculate_cost(b, q_yes, q_no)
}

#[test_only]
public fun market_liquidity_for_testing(market: &SimpleLMSRMarket): u64 {
    market.liquidity_param
}

#[test_only]
public fun market_q_yes_for_testing(market: &SimpleLMSRMarket): u64 {
    market.q_yes
}

#[test_only]
public fun market_q_no_for_testing(market: &SimpleLMSRMarket): u64 {
    market.q_no
}

#[test_only]
/// Create protocol treasury for testing (bypasses init function)
public fun create_treasury_for_testing(ctx: &mut TxContext): ProtocolTreasury {
    ProtocolTreasury {
        id: object::new(ctx),
        balance: balance::zero(),
        total_fees_collected: 0,
        admin: ctx.sender(),
    }
}

/// Event for resolution request
public struct ResolutionRequested has copy, drop {
    market_id: ID,
    statement: String,
    walrus_cid: String,
}

/// Request market resolution (anyone can call after resolve_time)
public fun request_resolution(market: &SimpleLMSRMarket, ctx: &mut TxContext) {
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, EMarketNotResolved);
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    event::emit(ResolutionRequested {
        market_id: object::uid_to_inner(&market.id),
        statement: market.statement,
        walrus_cid: market.walrus_cid,
    });
}

/// Internal function to resolve market (bypasses time check for early resolution)
/// This is public for use by early_resolution module but should not be called directly
public fun resolve_market_internal(
    market: &mut SimpleLMSRMarket,
    outcome: bool,
    _ctx: &mut TxContext,
) {
    assert!(!market.is_resolved, EMarketAlreadyResolved);

    market.is_resolved = true;
    market.outcome = option::some(outcome);

    let prob = get_probability_yes(market);

    event::emit(MarketResolved {
        market_id: object::uid_to_inner(&market.id),
        outcome,
        final_yes_probability: prob,
    });
}

/// Resolve market (oracle only) - requires resolve_time to have passed
public fun resolve_market(
    market: &mut SimpleLMSRMarket,
    outcome: bool,
    _oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, EMarketNotResolved);
    resolve_market_internal(market, outcome, ctx);
}

/// Redeem winning shares
#[allow(lint(self_transfer))]
public fun redeem(market: &mut SimpleLMSRMarket, ctx: &mut TxContext) {
    let user = ctx.sender();
    redeem_internal(market, user, ctx);
}

/// Redeem winning shares for a specific user (allows oracle to trigger redemption)
#[allow(lint(self_transfer))]
public fun redeem_for_user(market: &mut SimpleLMSRMarket, user: address, ctx: &mut TxContext) {
    redeem_internal(market, user, ctx);
}

/// Internal redemption logic
fun redeem_internal(market: &mut SimpleLMSRMarket, user: address, ctx: &mut TxContext) {
    assert!(market.is_resolved, EMarketNotResolved);

    let outcome = *option::borrow(&market.outcome);

    let shares_to_redeem = if (outcome) {
        // YES won
        if (!table::contains(&market.yes_shares, user)) {
            0
        } else {
            *table::borrow(&market.yes_shares, user)
        }
    } else {
        // NO won
        if (!table::contains(&market.no_shares, user)) {
            0
        } else {
            *table::borrow(&market.no_shares, user)
        }
    };

    assert!(shares_to_redeem > 0, ENotWinner);

    // Pay out 1:1
    let payout = balance::split(&mut market.balance, shares_to_redeem);
    let sui_coin = coin::from_balance(payout, ctx);

    // Clear user shares
    if (outcome && table::contains(&market.yes_shares, user)) {
        table::remove(&mut market.yes_shares, user);
    } else if (!outcome && table::contains(&market.no_shares, user)) {
        table::remove(&mut market.no_shares, user);
    };

    transfer::public_transfer(sui_coin, user);
}

/// Reclaim remaining liquidity after market resolution
/// Anyone can call this, but funds always go to the market creator
/// This allows oracle to automatically trigger reclaim after distributing winnings
#[allow(lint(self_transfer))]
public fun reclaim_liquidity(market: &mut SimpleLMSRMarket, ctx: &mut TxContext) {
    assert!(market.is_resolved, EMarketNotResolved);

    // Get remaining balance
    let remaining = balance::value(&market.balance);
    if (remaining > 0) {
        let reclaim_balance = balance::split(&mut market.balance, remaining);
        let reclaim_coin = coin::from_balance(reclaim_balance, ctx);
        // Always transfer to creator, regardless of who calls this function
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
public fun get_user_yes_shares(market: &SimpleLMSRMarket, user: address): u64 {
    if (table::contains(&market.yes_shares, user)) {
        *table::borrow(&market.yes_shares, user)
    } else {
        0
    }
}

public fun get_user_no_shares(market: &SimpleLMSRMarket, user: address): u64 {
    if (table::contains(&market.no_shares, user)) {
        *table::borrow(&market.no_shares, user)
    } else {
        0
    }
}

public fun get_max_loss(market: &SimpleLMSRMarket): u64 {
    market.initial_cost
}

public fun is_resolved(market: &SimpleLMSRMarket): bool {
    market.is_resolved
}

/// Get market ID (for use by other modules)
public fun get_market_id(market: &SimpleLMSRMarket): ID {
    object::uid_to_inner(&market.id)
}

/// Get resolve time (for use by other modules)
public fun get_resolve_time(market: &SimpleLMSRMarket): u64 {
    market.resolve_time
}

/// Get treasury balance
public fun get_treasury_balance(treasury: &ProtocolTreasury): u64 {
    balance::value(&treasury.balance)
}

/// Get total fees collected
public fun get_total_fees_collected(treasury: &ProtocolTreasury): u64 {
    treasury.total_fees_collected
}

/// Get treasury admin
public fun get_treasury_admin(treasury: &ProtocolTreasury): address {
    treasury.admin
}

/// Get market fees paid
public fun get_market_fees_paid(market: &SimpleLMSRMarket): u64 {
    market.total_fees_paid
}
