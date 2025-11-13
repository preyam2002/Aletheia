module aletheia::amm {
    use sui::coin::{Self, Coin};
    use sui::balance::{Self, Balance};
    use sui::event;

    // Error codes
    const EInsufficientLiquidity: u64 = 1;
    const EInvalidAmount: u64 = 3;
    const EInvalidPool: u64 = 4;
    const EInvalidSlippage: u64 = 8;

    // Fee constants (0.3% = 30 basis points)
    const FEE_BASIS_POINTS: u64 = 30;
    const BASIS_POINTS_DIVISOR: u64 = 10000;
    const MINIMUM_LIQUIDITY: u64 = 1000;

    // Liquidity Pool structure
    public struct Pool<phantom X, phantom Y> has key {
        id: UID,
        coin_x: Balance<X>,
        coin_y: Balance<Y>,
        lp_supply: u64,
        k_last: u128, // k value at last liquidity event (for fee calculation)
    }

    // Public constructor for creating pools (for use by market contract)
    public fun create_pool_internal<X, Y>(
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ): Pool<X, Y> {
        let amount_x = coin::value(&coin_x);
        let amount_y = coin::value(&coin_y);

        assert!(amount_x > 0, EInvalidAmount);
        assert!(amount_y > 0, EInvalidAmount);

        let pool_id = object::new(ctx);

        // Calculate initial k value
        let k = (amount_x as u128) * (amount_y as u128);

        // Mint initial LP tokens
        let lp_amount = if (amount_x < amount_y) {
            amount_x
        } else {
            amount_y
        };
        let final_lp_amount = if (lp_amount < MINIMUM_LIQUIDITY) {
            MINIMUM_LIQUIDITY
        } else {
            lp_amount
        };

        Pool<X, Y> {
            id: pool_id,
            coin_x: coin::into_balance(coin_x),
            coin_y: coin::into_balance(coin_y),
            lp_supply: final_lp_amount,
            k_last: k,
        }
    }

    // Create and share a pool (for market contract)
    public fun create_and_share_pool<X, Y>(
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ): ID {
        let pool = create_pool_internal(coin_x, coin_y, ctx);
        let pool_id = object::id(&pool);
        transfer::share_object(pool);
        pool_id
    }

    // LP Token - represents liquidity provider's share
    public struct LPToken<phantom X, phantom Y> has key, store {
        id: UID,
        pool_id: ID,
        amount: u64,
    }

    // Pool Registry - tracks all pools
    public struct PoolRegistry has key {
        id: UID,
        pools: vector<ID>,
    }

    // Events
    public struct PoolCreated<phantom X, phantom Y> has copy, drop {
        pool_id: ID,
        coin_x_amount: u64,
        coin_y_amount: u64,
    }

    public struct LiquidityAdded<phantom X, phantom Y> has copy, drop {
        pool_id: ID,
        provider: address,
        coin_x_amount: u64,
        coin_y_amount: u64,
        lp_tokens_minted: u64,
    }

    public struct LiquidityRemoved<phantom X, phantom Y> has copy, drop {
        pool_id: ID,
        provider: address,
        coin_x_amount: u64,
        coin_y_amount: u64,
        lp_tokens_burned: u64,
    }

    public struct Swap<phantom X, phantom Y> has copy, drop {
        pool_id: ID,
        trader: address,
        coin_x_in: u64,
        coin_y_out: u64,
        direction: bool, // true = X -> Y, false = Y -> X
    }

    // Initialize pool registry
    fun init(ctx: &mut TxContext) {
        transfer::share_object(PoolRegistry {
            id: object::new(ctx),
            pools: vector::empty(),
        });
    }

    // Create a new liquidity pool
    public fun create_pool<X, Y>(
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        ctx: &mut TxContext
    ) {
        let amount_x = coin::value(&coin_x);
        let amount_y = coin::value(&coin_y);

        assert!(amount_x > 0, EInvalidAmount);
        assert!(amount_y > 0, EInvalidAmount);

        let pool_id = object::new(ctx);
        let pool_id_copy = object::uid_to_inner(&pool_id);

        // Calculate initial k value
        let k = (amount_x as u128) * (amount_y as u128);

        // Mint initial LP tokens (geometric mean: sqrt(x * y))
        // Using minimum liquidity to prevent first LP from draining pool
        // Approximate sqrt using geometric mean approximation
        // For simplicity, use min(x, y) as initial LP tokens
        let lp_amount = if (amount_x < amount_y) {
            amount_x
        } else {
            amount_y
        };
        let final_lp_amount = if (lp_amount < MINIMUM_LIQUIDITY) {
            MINIMUM_LIQUIDITY
        } else {
            lp_amount
        };

        let pool = Pool<X, Y> {
            id: pool_id,
            coin_x: coin::into_balance(coin_x),
            coin_y: coin::into_balance(coin_y),
            lp_supply: final_lp_amount,
            k_last: k,
        };

        event::emit(PoolCreated<X, Y> {
            pool_id: pool_id_copy,
            coin_x_amount: amount_x,
            coin_y_amount: amount_y,
        });

        transfer::share_object(pool);
    }

    // Add liquidity to a pool
    #[allow(lint(self_transfer))]
    public fun add_liquidity<X, Y>(
        pool: &mut Pool<X, Y>,
        coin_x: Coin<X>,
        coin_y: Coin<Y>,
        min_lp_tokens: u64,
        ctx: &mut TxContext
    ) {
        let amount_x = coin::value(&coin_x);
        let amount_y = coin::value(&coin_y);

        assert!(amount_x > 0, EInvalidAmount);
        assert!(amount_y > 0, EInvalidAmount);

        let reserve_x = balance::value(&pool.coin_x);
        let reserve_y = balance::value(&pool.coin_y);

        // Calculate LP tokens to mint
        let lp_tokens: u64;
        if (pool.lp_supply == 0) {
            // First liquidity provision - use geometric mean approximation
            lp_tokens = if (amount_x < amount_y) {
                amount_x
            } else {
                amount_y
            };
        } else {
            // Calculate proportional LP tokens based on the smaller ratio
            let lp_from_x = (amount_x as u128) * (pool.lp_supply as u128) / (reserve_x as u128);
            let lp_from_y = (amount_y as u128) * (pool.lp_supply as u128) / (reserve_y as u128);
            lp_tokens = if (lp_from_x < lp_from_y) {
                (lp_from_x as u64)
            } else {
                (lp_from_y as u64)
            };
        };

        assert!(lp_tokens >= min_lp_tokens, EInvalidSlippage);

        // Add coins to pool
        balance::join(&mut pool.coin_x, coin::into_balance(coin_x));
        balance::join(&mut pool.coin_y, coin::into_balance(coin_y));

        // Update LP supply
        pool.lp_supply = pool.lp_supply + lp_tokens;

        // Update k_last
        let new_reserve_x = balance::value(&pool.coin_x);
        let new_reserve_y = balance::value(&pool.coin_y);
        pool.k_last = (new_reserve_x as u128) * (new_reserve_y as u128);

        // Create LP token
        let lp_token = LPToken<X, Y> {
            id: object::new(ctx),
            pool_id: object::uid_to_inner(&pool.id),
            amount: lp_tokens,
        };

        event::emit(LiquidityAdded<X, Y> {
            pool_id: object::uid_to_inner(&pool.id),
            provider: ctx.sender(),
            coin_x_amount: amount_x,
            coin_y_amount: amount_y,
            lp_tokens_minted: lp_tokens,
        });

        transfer::public_transfer(lp_token, ctx.sender());
    }

    // Remove liquidity from a pool
    #[allow(lint(self_transfer))]
    public fun remove_liquidity<X, Y>(
        pool: &mut Pool<X, Y>,
        lp_token: LPToken<X, Y>,
        min_x: u64,
        min_y: u64,
        ctx: &mut TxContext
    ) {
        let LPToken<X, Y> {
            id,
            pool_id,
            amount: lp_amount,
        } = lp_token;

        // Verify LP token belongs to this pool
        assert!(pool_id == object::uid_to_inner(&pool.id), EInvalidPool);
        assert!(lp_amount > 0, EInvalidAmount);

        let reserve_x = balance::value(&pool.coin_x);
        let reserve_y = balance::value(&pool.coin_y);

        // Calculate amounts to return
        let amount_x = (lp_amount as u128) * (reserve_x as u128) / (pool.lp_supply as u128);
        let amount_y = (lp_amount as u128) * (reserve_y as u128) / (pool.lp_supply as u128);

        assert!((amount_x as u64) >= min_x, EInvalidSlippage);
        assert!((amount_y as u64) >= min_y, EInvalidSlippage);

        // Update LP supply
        pool.lp_supply = pool.lp_supply - lp_amount;

        // Withdraw coins
        let coin_x_balance = balance::split(&mut pool.coin_x, amount_x as u64);
        let coin_y_balance = balance::split(&mut pool.coin_y, amount_y as u64);

        // Update k_last
        let new_reserve_x = balance::value(&pool.coin_x);
        let new_reserve_y = balance::value(&pool.coin_y);
        pool.k_last = (new_reserve_x as u128) * (new_reserve_y as u128);

        let coin_x = coin::from_balance(coin_x_balance, ctx);
        let coin_y = coin::from_balance(coin_y_balance, ctx);

        event::emit(LiquidityRemoved<X, Y> {
            pool_id: object::uid_to_inner(&pool.id),
            provider: ctx.sender(),
            coin_x_amount: amount_x as u64,
            coin_y_amount: amount_y as u64,
            lp_tokens_burned: lp_amount,
        });

        object::delete(id);
        transfer::public_transfer(coin_x, ctx.sender());
        transfer::public_transfer(coin_y, ctx.sender());
    }

    // Swap X for Y
    #[allow(lint(self_transfer))]
    public fun swap_x_to_y<X, Y>(
        pool: &mut Pool<X, Y>,
        coin_x: Coin<X>,
        min_y_out: u64,
        ctx: &mut TxContext
    ) {
        let amount_x_in = coin::value(&coin_x);
        assert!(amount_x_in > 0, EInvalidAmount);

        let reserve_x = balance::value(&pool.coin_x);
        let reserve_y = balance::value(&pool.coin_y);

        assert!(reserve_x > 0 && reserve_y > 0, EInsufficientLiquidity);

        // Calculate output amount using constant product formula: (x + dx) * (y - dy) = k
        // dy = (y * dx) / (x + dx)
        // Apply fee: amount_x_in * (1 - fee) = amount_x_in * (10000 - 30) / 10000
        let amount_x_in_after_fee = (amount_x_in as u128) * ((BASIS_POINTS_DIVISOR - FEE_BASIS_POINTS) as u128) / (BASIS_POINTS_DIVISOR as u128);
        let amount_y_out = amount_x_in_after_fee * (reserve_y as u128) / ((reserve_x as u128) + amount_x_in_after_fee);

        assert!((amount_y_out as u64) >= min_y_out, EInvalidSlippage);
        assert!((amount_y_out as u64) <= reserve_y, EInsufficientLiquidity);

        // Add input to pool
        balance::join(&mut pool.coin_x, coin::into_balance(coin_x));

        // Remove output from pool
        let coin_y_balance = balance::split(&mut pool.coin_y, amount_y_out as u64);
        let coin_y = coin::from_balance(coin_y_balance, ctx);

        event::emit(Swap<X, Y> {
            pool_id: object::uid_to_inner(&pool.id),
            trader: ctx.sender(),
            coin_x_in: amount_x_in,
            coin_y_out: amount_y_out as u64,
            direction: true,
        });

        transfer::public_transfer(coin_y, ctx.sender());
    }

    // Swap Y for X
    #[allow(lint(self_transfer))]
    public fun swap_y_to_x<X, Y>(
        pool: &mut Pool<X, Y>,
        coin_y: Coin<Y>,
        min_x_out: u64,
        ctx: &mut TxContext
    ) {
        let amount_y_in = coin::value(&coin_y);
        assert!(amount_y_in > 0, EInvalidAmount);

        let reserve_x = balance::value(&pool.coin_x);
        let reserve_y = balance::value(&pool.coin_y);

        assert!(reserve_x > 0 && reserve_y > 0, EInsufficientLiquidity);

        // Calculate output amount using constant product formula
        let amount_y_in_after_fee = (amount_y_in as u128) * ((BASIS_POINTS_DIVISOR - FEE_BASIS_POINTS) as u128) / (BASIS_POINTS_DIVISOR as u128);
        let amount_x_out = amount_y_in_after_fee * (reserve_x as u128) / ((reserve_y as u128) + amount_y_in_after_fee);

        assert!((amount_x_out as u64) >= min_x_out, EInvalidSlippage);
        assert!((amount_x_out as u64) <= reserve_x, EInsufficientLiquidity);

        // Add input to pool
        balance::join(&mut pool.coin_y, coin::into_balance(coin_y));

        // Remove output from pool
        let coin_x_balance = balance::split(&mut pool.coin_x, amount_x_out as u64);
        let coin_x = coin::from_balance(coin_x_balance, ctx);

        event::emit(Swap<X, Y> {
            pool_id: object::uid_to_inner(&pool.id),
            trader: ctx.sender(),
            coin_x_in: amount_x_out as u64,
            coin_y_out: amount_y_in,
            direction: false,
        });

        transfer::public_transfer(coin_x, ctx.sender());
    }

    // View functions
    public fun get_reserves<X, Y>(pool: &Pool<X, Y>): (u64, u64) {
        (balance::value(&pool.coin_x), balance::value(&pool.coin_y))
    }

    public fun get_lp_supply<X, Y>(pool: &Pool<X, Y>): u64 {
        pool.lp_supply
    }

    public fun get_price<X, Y>(pool: &Pool<X, Y>): (u64, u64) {
        let reserve_x = balance::value(&pool.coin_x);
        let reserve_y = balance::value(&pool.coin_y);
        if (reserve_x == 0 || reserve_y == 0) {
            (0, 0)
        } else {
            (reserve_y, reserve_x) // price = reserve_y / reserve_x
        }
    }

    public fun get_k<X, Y>(pool: &Pool<X, Y>): u128 {
        let reserve_x = balance::value(&pool.coin_x);
        let reserve_y = balance::value(&pool.coin_y);
        (reserve_x as u128) * (reserve_y as u128)
    }

    // Helper function to split balance from pool (for redemption)
    public fun split_balance_y<X, Y>(pool: &mut Pool<X, Y>, amount: u64): Balance<Y> {
        balance::split(&mut pool.coin_y, amount)
    }

    // Withdraw all SUI from pool (for pool consolidation on resolution)
    public fun withdraw_all_sui<X, Y>(pool: &mut Pool<X, Y>): Balance<Y> {
        let sui_amount = balance::value(&pool.coin_y);
        balance::split(&mut pool.coin_y, sui_amount)
    }

    // Deposit SUI into pool (for pool consolidation on resolution)
    public fun deposit_sui<X, Y>(pool: &mut Pool<X, Y>, sui: Balance<Y>) {
        balance::join(&mut pool.coin_y, sui);
    }

    // Get SUI reserve from pool
    public fun get_sui_reserve<X, Y>(pool: &Pool<X, Y>): u64 {
        balance::value(&pool.coin_y)
    }
}

