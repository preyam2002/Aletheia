/// Yielding LMSR Market - Prediction markets where bets earn yield
///
/// Features:
/// - Bets automatically earn APR while market is active
/// - Winners get: market winnings + yield
/// - Losers get: yield only (consolation prize)
/// - Only for long-term markets (e.g., 7+ days)
module aletheia::yielding_market {
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::table::{Self, Table};
    use sui::event;
    use sui::transfer;
    use std::string::String;
    use aletheia::yield_vault::{Self, VaultRegistry, VaultBalance};

    // ===== Errors =====
    const EMarketClosed: u64 = 0;
    const EMarketNotResolved: u64 = 1;
    const EAlreadyRedeemed: u64 = 2;
    const ENoPosition: u64 = 3;
    const EMarketTooShort: u64 = 4;

    const MIN_DURATION_FOR_YIELD: u64 = 604_800_000; // 7 days in ms

    // ===== Structs =====

    /// LMSR Market with integrated yield earning
    public struct YieldingMarket has key {
        id: UID,
        statement: String,
        close_time: u64,
        resolve_time: u64,

        // Market state
        is_resolved: bool,
        outcome: bool, // true = YES wins, false = NO wins

        // LMSR parameters
        q_yes: u64,
        q_no: u64,
        liquidity_param: u64,

        // Yield tracking
        vault_registry: address,    // VaultRegistry object ID
        vault_balance: address,     // VaultBalance object ID
        total_yield_earned: u64,    // Total yield distributed

        // User positions with yield tracking
        positions: Table<address, UserPosition>,
    }

    /// User's position with yield tracking
    public struct UserPosition has store {
        shares_yes: u64,
        shares_no: u64,
        deposit_time: u64,         // When they bought shares
        total_deposited: u64,      // Total SUI deposited
        has_redeemed: bool,
        yield_earned: u64,         // Accumulated yield
    }

    // ===== Events =====

    public struct MarketCreated has copy, drop {
        market_id: address,
        statement: String,
        close_time: u64,
        yield_enabled: bool,
    }

    public struct SharesPurchased has copy, drop {
        market_id: address,
        buyer: address,
        side: bool,
        shares: u64,
        cost: u64,
        deposited_to_vault: u64,
    }

    public struct MarketResolved has copy, drop {
        market_id: address,
        outcome: bool,
        total_yield_distributed: u64,
    }

    public struct WinningsRedeemed has copy, drop {
        market_id: address,
        user: address,
        market_payout: u64,
        yield_payout: u64,
        total_received: u64,
    }

    public struct YieldRedeemed has copy, drop {
        market_id: address,
        user: address,
        yield_amount: u64,
    }

    // ===== Public Functions =====

    /// Create a yielding market (requires minimum 7-day duration)
    public fun create_market(
        statement: String,
        close_time: u64,
        resolve_time: u64,
        liquidity_param: u64,
        initial_funding: Coin<SUI>,
        vault_registry: &VaultRegistry,
        vault_balance: &VaultBalance,
        ctx: &mut TxContext,
    ) {
        let now = tx_context::epoch_timestamp_ms(ctx);

        // Ensure market duration is long enough for yield
        assert!(close_time - now >= MIN_DURATION_FOR_YIELD, EMarketTooShort);

        let market = YieldingMarket {
            id: object::new(ctx),
            statement,
            close_time,
            resolve_time,
            is_resolved: false,
            outcome: false,
            q_yes: 0,
            q_no: 0,
            liquidity_param,
            vault_registry: object::id_address(vault_registry),
            vault_balance: object::id_address(vault_balance),
            total_yield_earned: 0,
            positions: table::new(ctx),
        };

        let market_id = object::id_address(&market);

        event::emit(MarketCreated {
            market_id,
            statement: market.statement,
            close_time,
            yield_enabled: true,
        });

        // Add initial funding to market (if provided)
        if (coin::value(&initial_funding) > 0) {
            // Handle initial funding
            transfer::public_transfer(initial_funding, tx_context::sender(ctx));
        } else {
            coin::destroy_zero(initial_funding);
        };

        transfer::share_object(market);
    }

    /// Buy shares - automatically deposits to yield vault
    public fun buy_shares(
        market: &mut YieldingMarket,
        vault_registry: &mut VaultRegistry,
        vault_balance: &mut VaultBalance,
        side: bool, // true = YES, false = NO
        shares_to_buy: u64,
        payment: Coin<SUI>,
        ctx: &mut TxContext,
    ) {
        let now = tx_context::epoch_timestamp_ms(ctx);
        assert!(now < market.close_time, EMarketClosed);

        let sender = tx_context::sender(ctx);
        let payment_amount = coin::value(&payment);

        // Calculate cost using LMSR
        let cost = calculate_cost(market, side, shares_to_buy);
        assert!(payment_amount >= cost, 1);

        // Update market shares
        if (side) {
            market.q_yes = market.q_yes + shares_to_buy;
        } else {
            market.q_no = market.q_no + shares_to_buy;
        };

        // Deposit payment to yield vault
        yield_vault::deposit(
            vault_registry,
            vault_balance,
            payment,
            ctx,
        );

        // Update or create user position
        if (!table::contains(&market.positions, sender)) {
            table::add(&mut market.positions, sender, UserPosition {
                shares_yes: 0,
                shares_no: 0,
                deposit_time: now,
                total_deposited: 0,
                has_redeemed: false,
                yield_earned: 0,
            });
        };

        let position = table::borrow_mut(&mut market.positions, sender);

        if (side) {
            position.shares_yes = position.shares_yes + shares_to_buy;
        } else {
            position.shares_no = position.shares_no + shares_to_buy;
        };

        position.total_deposited = position.total_deposited + payment_amount;

        // Update deposit time to latest (for yield calculation)
        position.deposit_time = now;

        event::emit(SharesPurchased {
            market_id: object::id_address(market),
            buyer: sender,
            side,
            shares: shares_to_buy,
            cost,
            deposited_to_vault: payment_amount,
        });
    }

    /// Resolve market
    public fun resolve_market(
        market: &mut YieldingMarket,
        outcome: bool,
        _ctx: &mut TxContext,
    ) {
        assert!(!market.is_resolved, 1);

        market.is_resolved = true;
        market.outcome = outcome;

        event::emit(MarketResolved {
            market_id: object::id_address(market),
            outcome,
            total_yield_distributed: market.total_yield_earned,
        });
    }

    /// Redeem winnings + yield (for winners)
    public fun redeem_winnings_with_yield(
        market: &mut YieldingMarket,
        vault_registry: &VaultRegistry,
        vault_balance: &mut VaultBalance,
        ctx: &mut TxContext,
    ) {
        assert!(market.is_resolved, EMarketNotResolved);

        let sender = tx_context::sender(ctx);
        assert!(table::contains(&market.positions, sender), ENoPosition);

        let position = table::borrow_mut(&mut market.positions, sender);
        assert!(!position.has_redeemed, EAlreadyRedeemed);

        let now = tx_context::epoch_timestamp_ms(ctx);

        // Extract values from position before using market
        let winning_shares = if (market.outcome) {
            position.shares_yes
        } else {
            position.shares_no
        };
        let total_deposited = position.total_deposited;
        let deposit_time = position.deposit_time;

        // Drop the borrow temporarily to use market
        let market_payout = calculate_payout(market, winning_shares);

        // Calculate yield earned during market duration
        let current_apr = yield_vault::get_current_apr(vault_registry);
        let yield_earned = calculate_yield(
            total_deposited,
            deposit_time,
            now,
            current_apr,
        );

        let total_payout = market_payout + yield_earned;

        // Update position (re-borrow)
        let position = table::borrow_mut(&mut market.positions, sender);
        position.has_redeemed = true;
        position.yield_earned = yield_earned;
        market.total_yield_earned = market.total_yield_earned + yield_earned;

        // Withdraw from vault
        let payout_coin = yield_vault::withdraw_from_vault(
            vault_balance,
            total_payout,
            ctx,
        );
        transfer::public_transfer(payout_coin, sender);

        event::emit(WinningsRedeemed {
            market_id: object::id_address(market),
            user: sender,
            market_payout,
            yield_payout: yield_earned,
            total_received: total_payout,
        });
    }

    /// Redeem yield only (for losers - consolation prize!)
    public fun redeem_yield_only(
        market: &mut YieldingMarket,
        vault_registry: &VaultRegistry,
        vault_balance: &mut VaultBalance,
        ctx: &mut TxContext,
    ) {
        assert!(market.is_resolved, EMarketNotResolved);

        let sender = tx_context::sender(ctx);
        assert!(table::contains(&market.positions, sender), ENoPosition);

        let position = table::borrow_mut(&mut market.positions, sender);
        assert!(!position.has_redeemed, EAlreadyRedeemed);

        let now = tx_context::epoch_timestamp_ms(ctx);

        // Calculate yield earned during market duration
        let current_apr = yield_vault::get_current_apr(vault_registry);
        let yield_earned = calculate_yield(
            position.total_deposited,
            position.deposit_time,
            now,
            current_apr,
        );

        // Losers get yield only (consolation prize)
        position.has_redeemed = true;
        position.yield_earned = yield_earned;
        market.total_yield_earned = market.total_yield_earned + yield_earned;

        // Withdraw yield from vault
        if (yield_earned > 0) {
            let yield_coin = yield_vault::withdraw_from_vault(
                vault_balance,
                yield_earned,
                ctx,
            );
            transfer::public_transfer(yield_coin, sender);
        };

        event::emit(YieldRedeemed {
            market_id: object::id_address(market),
            user: sender,
            yield_amount: yield_earned,
        });
    }

    // ===== View Functions =====

    public fun get_user_position(
        market: &YieldingMarket,
        user: address,
    ): (u64, u64, u64, bool) {
        if (!table::contains(&market.positions, user)) {
            return (0, 0, 0, false)
        };

        let position = table::borrow(&market.positions, user);
        (
            position.shares_yes,
            position.shares_no,
            position.total_deposited,
            position.has_redeemed,
        )
    }

    public fun calculate_pending_yield(
        market: &YieldingMarket,
        vault_registry: &VaultRegistry,
        user: address,
        current_time: u64,
    ): u64 {
        if (!table::contains(&market.positions, user)) {
            return 0
        };

        let position = table::borrow(&market.positions, user);
        let apr = yield_vault::get_current_apr(vault_registry);

        calculate_yield(
            position.total_deposited,
            position.deposit_time,
            current_time,
            apr,
        )
    }

    // ===== Internal Functions =====

    fun calculate_cost(
        _market: &YieldingMarket,
        _side: bool,
        shares: u64,
    ): u64 {
        // Simplified LMSR cost function
        // Cost = b * ln((e^((q+s)/b) + e^(q_other/b)) / (e^(q/b) + e^(q_other/b)))
        // Simplified for demonstration
        shares * 1_000_000_000 / 100 // Simplified pricing
    }

    fun calculate_payout(
        _market: &YieldingMarket,
        winning_shares: u64,
    ): u64 {
        // Payout based on winning shares
        winning_shares * 1_000_000_000 // Simplified - 1 SUI per share
    }

    fun calculate_yield(
        principal: u64,
        start_time: u64,
        end_time: u64,
        apr_bps: u64,
    ): u64 {
        if (end_time <= start_time) {
            return 0
        };

        let time_elapsed_ms = end_time - start_time;

        // yield = principal * APR * time / 10000 / year_in_ms
        let yield_amount = (principal * apr_bps * time_elapsed_ms)
                          / (10000 * 31_536_000_000);

        yield_amount
    }
}
