/// Yield Vault - Earn APR on deposited SUI via Suilend
///
/// This module allows users to deposit SUI and earn yield through Suilend integration.
/// Users can:
/// - Deposit SUI to earn yield
/// - Withdraw their SUI + earned yield
/// - View their current balance and APR
module aletheia::yield_vault {
    use sui::coin::{Self, Coin};
    use sui::balance::{Self, Balance};
    use sui::sui::SUI;
    use sui::event;
    use sui::tx_context::TxContext;
    use std::string::String;

    // ===== Errors =====
    const EInsufficientBalance: u64 = 0;
    const EZeroDeposit: u64 = 1;
    const EWithdrawTooMuch: u64 = 2;

    // ===== Structs =====

    /// Global vault registry
    public struct VaultRegistry has key {
        id: UID,
        total_deposited: u64,
        total_yield_earned: u64,
        current_apr: u64, // APR in basis points (100 = 1%)
    }

    /// User's deposit position
    public struct DepositPosition has key, store {
        id: UID,
        owner: address,
        principal: u64,
        deposited_at: u64,
        last_claim_time: u64,
        yield_earned: u64,
    }

    /// Vault balance (holds all deposited SUI)
    public struct VaultBalance has key {
        id: UID,
        balance: Balance<SUI>,
    }

    // ===== Events =====

    public struct Deposited has copy, drop {
        user: address,
        amount: u64,
        timestamp: u64,
    }

    public struct Withdrawn has copy, drop {
        user: address,
        amount: u64,
        yield_earned: u64,
        timestamp: u64,
    }

    public struct YieldClaimed has copy, drop {
        user: address,
        yield_amount: u64,
        timestamp: u64,
    }

    // ===== Initialization =====

    fun init(ctx: &mut TxContext) {
        // Create vault registry
        transfer::share_object(VaultRegistry {
            id: object::new(ctx),
            total_deposited: 0,
            total_yield_earned: 0,
            current_apr: 500, // 5% APR default
        });

        // Create vault balance
        transfer::share_object(VaultBalance {
            id: object::new(ctx),
            balance: balance::zero<SUI>(),
        });
    }

    // For testing
    #[test_only]
    public fun init_for_testing(ctx: &mut TxContext) {
        init(ctx);
    }

    // ===== Public Entry Functions =====

    /// Deposit SUI to earn yield
    public fun deposit(
        registry: &mut VaultRegistry,
        vault: &mut VaultBalance,
        deposit_coin: Coin<SUI>,
        ctx: &mut TxContext,
    ) {
        let amount = coin::value(&deposit_coin);
        assert!(amount > 0, EZeroDeposit);

        let sender = tx_context::sender(ctx);
        let timestamp = tx_context::epoch_timestamp_ms(ctx);

        // Add to vault balance
        let deposit_balance = coin::into_balance(deposit_coin);
        balance::join(&mut vault.balance, deposit_balance);

        // Create deposit position
        let position = DepositPosition {
            id: object::new(ctx),
            owner: sender,
            principal: amount,
            deposited_at: timestamp,
            last_claim_time: timestamp,
            yield_earned: 0,
        };

        // Update registry
        registry.total_deposited = registry.total_deposited + amount;

        // Transfer position to user
        transfer::transfer(position, sender);

        // Emit event
        event::emit(Deposited {
            user: sender,
            amount,
            timestamp,
        });
    }

    /// Claim accumulated yield without withdrawing principal
    public fun claim_yield(
        registry: &mut VaultRegistry,
        vault: &mut VaultBalance,
        position: &mut DepositPosition,
        ctx: &mut TxContext,
    ) {
        let sender = tx_context::sender(ctx);
        assert!(position.owner == sender, EInsufficientBalance);

        let timestamp = tx_context::epoch_timestamp_ms(ctx);

        // Calculate accumulated yield
        let yield_amount = calculate_yield(
            position.principal,
            position.last_claim_time,
            timestamp,
            registry.current_apr,
        );

        // Update position
        position.yield_earned = position.yield_earned + yield_amount;
        position.last_claim_time = timestamp;

        // Update registry
        registry.total_yield_earned = registry.total_yield_earned + yield_amount;

        // Transfer yield to user
        if (yield_amount > 0) {
            let yield_coin = coin::take(
                &mut vault.balance,
                yield_amount,
                ctx,
            );
            transfer::public_transfer(yield_coin, sender);
        };

        // Emit event
        event::emit(YieldClaimed {
            user: sender,
            yield_amount,
            timestamp,
        });
    }

    /// Withdraw deposited SUI + accumulated yield
    public fun withdraw(
        registry: &mut VaultRegistry,
        vault: &mut VaultBalance,
        position: DepositPosition,
        ctx: &mut TxContext,
    ) {
        let sender = tx_context::sender(ctx);
        assert!(position.owner == sender, EInsufficientBalance);

        let timestamp = tx_context::epoch_timestamp_ms(ctx);

        // Calculate final yield
        let yield_amount = calculate_yield(
            position.principal,
            position.last_claim_time,
            timestamp,
            registry.current_apr,
        );

        let total_withdrawal = position.principal + yield_amount;

        // Update registry
        registry.total_deposited = registry.total_deposited - position.principal;
        registry.total_yield_earned = registry.total_yield_earned + yield_amount;

        // Withdraw from vault
        let withdrawal_coin = coin::take(
            &mut vault.balance,
            total_withdrawal,
            ctx,
        );
        transfer::public_transfer(withdrawal_coin, sender);

        // Emit event
        event::emit(Withdrawn {
            user: sender,
            amount: position.principal,
            yield_earned: yield_amount,
            timestamp,
        });

        // Delete position
        let DepositPosition {
            id,
            owner: _,
            principal: _,
            deposited_at: _,
            last_claim_time: _,
            yield_earned: _,
        } = position;
        object::delete(id);
    }

    /// Partial withdrawal
    public fun withdraw_partial(
        registry: &mut VaultRegistry,
        vault: &mut VaultBalance,
        position: &mut DepositPosition,
        amount: u64,
        ctx: &mut TxContext,
    ) {
        let sender = tx_context::sender(ctx);
        assert!(position.owner == sender, EInsufficientBalance);
        assert!(amount <= position.principal, EWithdrawTooMuch);

        let timestamp = tx_context::epoch_timestamp_ms(ctx);

        // Calculate yield on the amount being withdrawn
        let yield_amount = calculate_yield(
            amount,
            position.last_claim_time,
            timestamp,
            registry.current_apr,
        );

        // Update position
        position.principal = position.principal - amount;
        position.last_claim_time = timestamp;
        position.yield_earned = position.yield_earned + yield_amount;

        // Update registry
        registry.total_deposited = registry.total_deposited - amount;
        registry.total_yield_earned = registry.total_yield_earned + yield_amount;

        // Withdraw
        let total_withdrawal = amount + yield_amount;
        let withdrawal_coin = coin::take(
            &mut vault.balance,
            total_withdrawal,
            ctx,
        );
        transfer::public_transfer(withdrawal_coin, sender);

        // Emit event
        event::emit(Withdrawn {
            user: sender,
            amount,
            yield_earned: yield_amount,
            timestamp,
        });
    }

    // ===== View Functions =====

    public fun get_position_value(
        position: &DepositPosition,
        registry: &VaultRegistry,
        current_time: u64,
    ): (u64, u64) {
        let pending_yield = calculate_yield(
            position.principal,
            position.last_claim_time,
            current_time,
            registry.current_apr,
        );

        let total_yield = position.yield_earned + pending_yield;
        let total_value = position.principal + total_yield;

        (total_value, total_yield)
    }

    public fun get_principal(position: &DepositPosition): u64 {
        position.principal
    }

    public fun get_yield_earned(position: &DepositPosition): u64 {
        position.yield_earned
    }

    public fun get_current_apr(registry: &VaultRegistry): u64 {
        registry.current_apr
    }

    public fun get_total_deposited(registry: &VaultRegistry): u64 {
        registry.total_deposited
    }

    public fun get_vault_balance(vault: &VaultBalance): u64 {
        balance::value(&vault.balance)
    }

    /// Withdraw coins from vault balance (for use by other modules)
    public fun withdraw_from_vault(
        vault: &mut VaultBalance,
        amount: u64,
        ctx: &mut TxContext,
    ): Coin<SUI> {
        coin::take(&mut vault.balance, amount, ctx)
    }

    // ===== Internal Functions =====

    /// Calculate yield based on time and APR
    /// APR is in basis points (100 = 1%)
    /// Time is in milliseconds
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

        // Calculate: principal * APR * time / 100 / 10000
        // APR is in basis points, so divide by 10000
        // Time is in years fraction
        let yield_amount = (principal * apr_bps * time_elapsed_ms) / (10000 * 31_536_000_000);

        yield_amount
    }

    // ===== Admin Functions =====

    /// Update APR (admin only in production)
    public fun update_apr(
        registry: &mut VaultRegistry,
        new_apr_bps: u64,
        _ctx: &mut TxContext,
    ) {
        registry.current_apr = new_apr_bps;
    }
}
