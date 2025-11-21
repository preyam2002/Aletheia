/// Protocol Treasury Module
/// Unified fee collection and management for all market types
/// Provides single source of truth for protocol revenue
module aletheia::protocol_treasury;

use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use sui::event;

// Error codes
const EInsufficientFees: u64 = 1;
const ENotAdmin: u64 = 2;

// Fee configuration (in basis points: 30 = 0.3%)
const TRADING_FEE_BPS: u64 = 30;

/// Protocol treasury for collecting trading fees from all markets
public struct ProtocolTreasury has key {
    id: UID,
    balance: Balance<SUI>,
    total_fees_collected: u64,
    admin: address,
}

/// Admin capability for treasury management
public struct TreasuryAdminCap has key, store {
    id: UID,
}

// Events
public struct FeesWithdrawn has copy, drop {
    admin: address,
    amount: u64,
    remaining_balance: u64,
}

public struct FeeCollected has copy, drop {
    market_id: ID,
    trader: address,
    fee_amount: u64,
    total_fees: u64,
}

/// Initialize module and create treasury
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

    // Transfer admin capability to deployer
    transfer::public_transfer(
        TreasuryAdminCap {
            id: object::new(ctx),
        },
        sender,
    );
}

/// Calculate trading fee from a price (0.3%)
public fun calculate_fee(price: u64): u64 {
    let price_u128 = (price as u128);
    let fee_bps_u128 = (TRADING_FEE_BPS as u128);
    let fee_u128 = (price_u128 * fee_bps_u128) / 10000;
    (fee_u128 as u64)
}

/// Collect fee from a trade
public fun collect_fee(
    treasury: &mut ProtocolTreasury,
    market_id: ID,
    trader: address,
    fee: Coin<SUI>,
) {
    let fee_amount = coin::value(&fee);
    balance::join(&mut treasury.balance, coin::into_balance(fee));
    treasury.total_fees_collected = treasury.total_fees_collected + fee_amount;

    event::emit(FeeCollected {
        market_id,
        trader,
        fee_amount,
        total_fees: treasury.total_fees_collected,
    });
}

/// Collect fee from balance
public fun collect_fee_from_balance(
    treasury: &mut ProtocolTreasury,
    market_id: ID,
    trader: address,
    fee: Balance<SUI>,
) {
    let fee_amount = balance::value(&fee);
    balance::join(&mut treasury.balance, fee);
    treasury.total_fees_collected = treasury.total_fees_collected + fee_amount;

    event::emit(FeeCollected {
        market_id,
        trader,
        fee_amount,
        total_fees: treasury.total_fees_collected,
    });
}

/// Withdraw protocol fees (admin only)
#[allow(lint(self_transfer))]
public fun withdraw_fees(
    treasury: &mut ProtocolTreasury,
    _admin_cap: &TreasuryAdminCap,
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
    admin_cap: &TreasuryAdminCap,
    ctx: &mut TxContext,
) {
    let amount = balance::value(&treasury.balance);
    if (amount > 0) {
        withdraw_fees(treasury, admin_cap, amount, ctx);
    };
}

/// Update treasury admin (current admin only)
public fun update_admin(
    treasury: &mut ProtocolTreasury,
    _admin_cap: &TreasuryAdminCap,
    new_admin: address,
    ctx: &TxContext,
) {
    assert!(treasury.admin == ctx.sender(), ENotAdmin);
    treasury.admin = new_admin;
}

/// View functions
public fun get_balance(treasury: &ProtocolTreasury): u64 {
    balance::value(&treasury.balance)
}

public fun get_total_fees_collected(treasury: &ProtocolTreasury): u64 {
    treasury.total_fees_collected
}

public fun get_admin(treasury: &ProtocolTreasury): address {
    treasury.admin
}

public fun get_fee_bps(): u64 {
    TRADING_FEE_BPS
}

// Test helpers
#[test_only]
public fun create_treasury_for_testing(ctx: &mut TxContext): ProtocolTreasury {
    ProtocolTreasury {
        id: object::new(ctx),
        balance: balance::zero(),
        total_fees_collected: 0,
        admin: ctx.sender(),
    }
}

#[test_only]
public fun treasury_balance_for_testing(treasury: &ProtocolTreasury): u64 {
    balance::value(&treasury.balance)
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
