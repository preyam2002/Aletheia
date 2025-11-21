/// Oracle Module
/// Provides oracle capabilities for market resolution
/// Centralized oracle management for all market types
module aletheia::oracle;

use sui::event;

// Error codes
const ENotOracle: u64 = 1;

/// Oracle capability for market resolution
/// Holder can resolve markets and provide off-chain data
public struct OracleCapability has key, store {
    id: UID,
    oracle_address: address,
}

/// Event when oracle capability is created
public struct OracleCreated has copy, drop {
    oracle_id: ID,
    oracle_address: address,
    timestamp: u64,
}

/// Initialize module - create oracle capability for deployer
fun init(ctx: &mut TxContext) {
    let sender = ctx.sender();

    let oracle_cap = OracleCapability {
        id: object::new(ctx),
        oracle_address: sender,
    };

    let oracle_id = object::id(&oracle_cap);

    event::emit(OracleCreated {
        oracle_id,
        oracle_address: sender,
        timestamp: ctx.epoch_timestamp_ms(),
    });

    transfer::public_transfer(oracle_cap, sender);
}

/// Create a new oracle capability (for multi-oracle systems)
/// Can only be called by existing oracle holder
public fun create_oracle_capability(
    _existing_oracle: &OracleCapability,
    new_oracle_address: address,
    ctx: &mut TxContext,
) {
    let oracle_cap = OracleCapability {
        id: object::new(ctx),
        oracle_address: new_oracle_address,
    };

    let oracle_id = object::id(&oracle_cap);

    event::emit(OracleCreated {
        oracle_id,
        oracle_address: new_oracle_address,
        timestamp: ctx.epoch_timestamp_ms(),
    });

    transfer::public_transfer(oracle_cap, new_oracle_address);
}

/// Verify that sender has oracle capability
public fun assert_is_oracle(oracle_cap: &OracleCapability, ctx: &TxContext) {
    assert!(oracle_cap.oracle_address == ctx.sender(), ENotOracle);
}

/// Get oracle address from capability
public fun get_oracle_address(oracle_cap: &OracleCapability): address {
    oracle_cap.oracle_address
}

/// Transfer oracle capability to new address
public fun transfer_capability(
    oracle_cap: OracleCapability,
    new_address: address,
) {
    transfer::public_transfer(oracle_cap, new_address);
}

// Test helpers
#[test_only]
public fun create_oracle_capability_for_testing(ctx: &mut TxContext): OracleCapability {
    OracleCapability {
        id: object::new(ctx),
        oracle_address: ctx.sender(),
    }
}

#[test_only]
public fun destroy_oracle_capability_for_testing(cap: OracleCapability) {
    let OracleCapability { id, oracle_address: _ } = cap;
    object::delete(id);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
