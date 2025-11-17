/// Price Prediction Game Module
/// Short-term price prediction game where users bet on UP/DOWN movements
/// Admin-funded with secure payout mechanism
module aletheia::price_game;

use sui::coin::{Self, Coin};
use sui::balance::{Self, Balance};
use sui::sui::SUI;
use sui::table::{Self, Table};
use sui::event;
use std::string::String;

// Error codes
const EGameNotActive: u64 = 1;
const EInsufficientBet: u64 = 2;
const EGameNotFinished: u64 = 3;
const EUnauthorized: u64 = 4;
const EAlreadyClaimed: u64 = 5;
const EInsufficientFunds: u64 = 6;
const ENotAdmin: u64 = 7;

/// Admin capability for game management
public struct GameAdminCap has key, store {
    id: UID,
}

/// Game session for a user
public struct GameSession has key, store {
    id: UID,
    player: address,
    asset: String, // "SUI", "SOL", "ETH", "BTC"
    prediction: bool, // true = UP, false = DOWN
    bet_amount: u64, // in MIST (smallest SUI unit)
    start_price: u64, // Price when game started (in cents)
    start_time: u64, // Timestamp when game started
    duration: u64, // Game duration in milliseconds (30 seconds default)
    is_finished: bool,
    is_claimed: bool,
    won: Option<bool>, // None = not resolved, Some(true) = won, Some(false) = lost
    end_price: Option<u64>, // Final price when resolved
}

/// Game treasury holding admin funds for payouts
public struct GameTreasury has key {
    id: UID,
    balance: Balance<SUI>, // Admin-funded treasury
    total_paid_out: u64,
    total_collected: u64,
    admin: address,
}

/// Game statistics
public struct GameStats has key {
    id: UID,
    total_games: u64,
    total_wins: u64,
    total_losses: u64,
}

/// Events
public struct GameStarted has copy, drop {
    session_id: ID,
    player: address,
    asset: String,
    prediction: bool,
    bet_amount: u64,
    start_price: u64,
    start_time: u64,
}

public struct GameResolved has copy, drop {
    session_id: ID,
    player: address,
    won: bool,
    start_price: u64,
    end_price: u64,
    payout: u64,
}

public struct PayoutClaimed has copy, drop {
    session_id: ID,
    player: address,
    amount: u64,
}

/// Initialize module
fun init(ctx: &mut TxContext) {
    // Create admin capability
    let admin_cap = GameAdminCap {
        id: object::new(ctx),
    };
    transfer::transfer(admin_cap, ctx.sender());

    // Create game treasury
    let treasury = GameTreasury {
        id: object::new(ctx),
        balance: balance::zero(),
        total_paid_out: 0,
        total_collected: 0,
        admin: ctx.sender(),
    };
    transfer::share_object(treasury);

    // Create game stats
    let stats = GameStats {
        id: object::new(ctx),
        total_games: 0,
        total_wins: 0,
        total_losses: 0,
    };
    transfer::share_object(stats);
}

/// Admin funds the treasury
public fun fund_treasury(
    treasury: &mut GameTreasury,
    funding: Coin<SUI>,
    _admin_cap: &GameAdminCap,
    ctx: &TxContext,
) {
    assert!(ctx.sender() == treasury.admin, ENotAdmin);
    let amount = coin::value(&funding);
    balance::join(&mut treasury.balance, coin::into_balance(funding));
}

/// Start a new game session
public fun start_game(
    treasury: &mut GameTreasury,
    stats: &mut GameStats,
    asset: String, // "SUI", "SOL", "ETH", "BTC"
    prediction: bool, // true = UP, false = DOWN
    start_price: u64, // Current price in cents
    bet: Coin<SUI>,
    ctx: &mut TxContext,
): GameSession {
    let bet_amount = coin::value(&bet);

    // Minimum bet: 0.1 SUI (100_000_000 MIST)
    assert!(bet_amount >= 100_000_000, EInsufficientBet);

    // Add bet to treasury
    balance::join(&mut treasury.balance, coin::into_balance(bet));
    treasury.total_collected = treasury.total_collected + bet_amount;

    let session = GameSession {
        id: object::new(ctx),
        player: ctx.sender(),
        asset,
        prediction,
        bet_amount,
        start_price,
        start_time: ctx.epoch_timestamp_ms(),
        duration: 30000, // 30 seconds
        is_finished: false,
        is_claimed: false,
        won: option::none(),
        end_price: option::none(),
    };

    let session_id = object::id(&session);

    event::emit(GameStarted {
        session_id,
        player: ctx.sender(),
        asset: session.asset,
        prediction: session.prediction,
        bet_amount: session.bet_amount,
        start_price: session.start_price,
        start_time: session.start_time,
    });

    stats.total_games = stats.total_games + 1;

    session
}

/// Resolve game session with final price (admin or oracle calls this)
public fun resolve_game(
    session: &mut GameSession,
    treasury: &mut GameTreasury,
    stats: &mut GameStats,
    end_price: u64, // Final price in cents
    _admin_cap: &GameAdminCap,
    ctx: &mut TxContext,
) {
    assert!(!session.is_finished, EGameNotActive);
    assert!(ctx.epoch_timestamp_ms() >= session.start_time + session.duration, EGameNotFinished);

    session.end_price = option::some(end_price);
    session.is_finished = true;

    // Determine winner
    let price_went_up = end_price > session.start_price;
    let user_predicted_up = session.prediction;
    let won = price_went_up == user_predicted_up;

    session.won = option::some(won);

    let payout = if (won) {
        // Winner gets 1.95x their bet (5% house edge)
        let winnings = (session.bet_amount * 195) / 100;
        winnings
    } else {
        0
    };

    if (won) {
        stats.total_wins = stats.total_wins + 1;
    } else {
        stats.total_losses = stats.total_losses + 1;
    };

    event::emit(GameResolved {
        session_id: object::id(session),
        player: session.player,
        won,
        start_price: session.start_price,
        end_price,
        payout,
    });
}

/// Claim winnings from a resolved game
public fun claim_winnings(
    session: &mut GameSession,
    treasury: &mut GameTreasury,
    ctx: &mut TxContext,
) {
    assert!(session.is_finished, EGameNotFinished);
    assert!(!session.is_claimed, EAlreadyClaimed);
    assert!(ctx.sender() == session.player, EUnauthorized);

    session.is_claimed = true;

    let won = *option::borrow(&session.won);
    if (won) {
        let payout = (session.bet_amount * 195) / 100;

        // Ensure treasury has sufficient funds
        assert!(balance::value(&treasury.balance) >= payout, EInsufficientFunds);

        let payout_balance = balance::split(&mut treasury.balance, payout);
        let payout_coin = coin::from_balance(payout_balance, ctx);

        treasury.total_paid_out = treasury.total_paid_out + payout;

        event::emit(PayoutClaimed {
            session_id: object::id(session),
            player: session.player,
            amount: payout,
        });

        transfer::public_transfer(payout_coin, session.player);
    };
}

/// Auto-resolve and claim in one transaction (convenience function)
public fun resolve_and_claim(
    session: &mut GameSession,
    treasury: &mut GameTreasury,
    stats: &mut GameStats,
    end_price: u64,
    admin_cap: &GameAdminCap,
    ctx: &mut TxContext,
) {
    resolve_game(session, treasury, stats, end_price, admin_cap, ctx);
    claim_winnings(session, treasury, ctx);
}

/// View functions
public fun get_session_info(session: &GameSession): (address, String, bool, u64, u64, u64, bool, bool) {
    (
        session.player,
        session.asset,
        session.prediction,
        session.bet_amount,
        session.start_price,
        session.start_time,
        session.is_finished,
        session.is_claimed,
    )
}

public fun get_treasury_balance(treasury: &GameTreasury): u64 {
    balance::value(&treasury.balance)
}

public fun get_stats(stats: &GameStats): (u64, u64, u64) {
    (stats.total_games, stats.total_wins, stats.total_losses)
}

public fun is_session_finished(session: &GameSession): bool {
    session.is_finished
}

public fun has_claimed(session: &GameSession): bool {
    session.is_claimed
}

public fun get_result(session: &GameSession): (bool, Option<bool>) {
    (session.is_finished, session.won)
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
