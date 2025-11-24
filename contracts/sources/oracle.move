/// Oracle Module
/// Provides oracle capabilities for market resolution
/// Centralized oracle management for all market types
/// Supports both traditional oracle and AWS Nitro Enclave attestation-based resolution
module aletheia::oracle;

use sui::event;
use sui::object::{UID};
use std::option::{Option};

// Error codes
const ENotOracle: u64 = 1;

/// Oracle capability for market resolution
/// Holder can resolve markets and provide off-chain data
public struct OracleCapability has key, store {
    id: UID,
    oracle_address: address,
    /// Optional: Reference to Nautilus enclave registry for attestation-based resolution
    enclave_registry_id: Option<ID>,
    /// Whether this oracle requires attestation verification
    requires_attestation: bool,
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
        enclave_registry_id: option::none(),
        requires_attestation: false, // Default: traditional oracle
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
        enclave_registry_id: option::none(),
        requires_attestation: false,
    };

    let oracle_id = object::id(&oracle_cap);

    event::emit(OracleCreated {
        oracle_id,
        oracle_address: new_oracle_address,
        timestamp: ctx.epoch_timestamp_ms(),
    });

    transfer::public_transfer(oracle_cap, new_oracle_address);
}

/// Create an attestation-enabled oracle capability
/// This oracle requires Nautilus enclave attestation verification
public fun create_attestation_oracle(
    _existing_oracle: &OracleCapability,
    new_oracle_address: address,
    enclave_registry_id: ID,
    ctx: &mut TxContext,
) {
    let oracle_cap = OracleCapability {
        id: object::new(ctx),
        oracle_address: new_oracle_address,
        enclave_registry_id: option::some(enclave_registry_id),
        requires_attestation: true,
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

/// Update existing oracle capability to require attestation
/// Takes ownership of the capability, updates it, and transfers it back
/// Only the oracle owner can call this
public entry fun update_to_attestation_oracle(
    oracle_cap: OracleCapability,
    enclave_registry_id: ID,
    ctx: &mut TxContext,
) {
    let sender = ctx.sender();
    assert!(oracle_cap.oracle_address == sender, ENotOracle);
    
    // Update the capability - keep same UID to preserve object ID
    let updated_cap = OracleCapability {
        id: oracle_cap.id,
        oracle_address: oracle_cap.oracle_address,
        enclave_registry_id: option::some(enclave_registry_id),
        requires_attestation: true,
    };
    
    // Transfer back to owner (same address, same object ID)
    transfer::public_transfer(updated_cap, sender);
}

/// Check if oracle requires attestation verification
public fun requires_attestation(oracle_cap: &OracleCapability): bool {
    oracle_cap.requires_attestation
}

/// Get enclave registry ID if attestation is required
public fun get_enclave_registry_id(oracle_cap: &OracleCapability): Option<ID> {
    oracle_cap.enclave_registry_id
}

// Test helpers
#[test_only]
public fun create_oracle_capability_for_testing(ctx: &mut TxContext): OracleCapability {
    OracleCapability {
        id: object::new(ctx),
        oracle_address: ctx.sender(),
        enclave_registry_id: option::none(),
        requires_attestation: false,
    }
}

#[test_only]
public fun destroy_oracle_capability_for_testing(cap: OracleCapability) {
    let OracleCapability { id, oracle_address: _, enclave_registry_id: _, requires_attestation: _ } = cap;
    object::delete(id);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
