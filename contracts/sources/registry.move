module aletheia::registry {
    use sui::table::{Self, Table};
    use std::string::String;

    // Registry to track all markets
    public struct MarketRegistry has key {
        id: UID,
        markets: Table<ID, MarketInfo>,
        total_markets: u64,
    }

    // Market metadata for indexing
    public struct MarketInfo has store, drop, copy {
        market_id: ID,
        statement: String,
        category: String,
        creator: address,
        created_at: u64,
        is_resolved: bool,
    }

    // Initialize registry (called once on deployment)
    fun init(ctx: &mut TxContext) {
        let registry = MarketRegistry {
            id: object::new(ctx),
            markets: table::new(ctx),
            total_markets: 0,
        };

        transfer::share_object(registry);
    }

    // Register a new market
    public fun register_market(
        registry: &mut MarketRegistry,
        market_id: ID,
        statement: String,
        category: String,
        creator: address,
        created_at: u64,
        _ctx: &mut TxContext
    ) {
        let info = MarketInfo {
            market_id,
            statement,
            category,
            creator,
            created_at,
            is_resolved: false,
        };

        table::add(&mut registry.markets, market_id, info);
        registry.total_markets = registry.total_markets + 1;
    }

    // Update market resolution status
    public fun mark_resolved(
        registry: &mut MarketRegistry,
        market_id: ID,
        _ctx: &mut TxContext
    ) {
        let info = table::borrow_mut(&mut registry.markets, market_id);
        info.is_resolved = true;
    }

    // View function
    public fun get_total_markets(registry: &MarketRegistry): u64 {
        registry.total_markets
    }

    public fun is_market_resolved(registry: &MarketRegistry, market_id: ID): bool {
        if (table::contains(&registry.markets, market_id)) {
            let info = table::borrow(&registry.markets, market_id);
            info.is_resolved
        } else {
            false
        }
    }
}
