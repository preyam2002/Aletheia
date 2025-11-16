/// Admin Management Module
/// Handles admin capabilities and permissions for market creation
module aletheia::admin;

use sui::table::{Self, Table};
use sui::event;

// Error codes
const ENotAdmin: u64 = 1;
const EAlreadyAdmin: u64 = 2;

/// Global admin registry
public struct AdminRegistry has key {
    id: UID,
    admins: Table<address, bool>, // address -> is_admin
    super_admin: address, // Original deployer
}

/// Admin added event
public struct AdminAdded has copy, drop {
    admin_address: address,
    added_by: address,
    timestamp: u64,
}

/// Admin removed event
public struct AdminRemoved has copy, drop {
    admin_address: address,
    removed_by: address,
    timestamp: u64,
}

/// Initialize admin registry (called once at deployment)
fun init(ctx: &mut TxContext) {
    let super_admin = ctx.sender();

    let mut admin_table = table::new<address, bool>(ctx);
    table::add(&mut admin_table, super_admin, true);

    let registry = AdminRegistry {
        id: object::new(ctx),
        admins: admin_table,
        super_admin,
    };

    transfer::share_object(registry);
}

/// Check if an address is an admin
public fun is_admin(registry: &AdminRegistry, addr: address): bool {
    table::contains(&registry.admins, addr) && *table::borrow(&registry.admins, addr)
}

/// Check if sender is admin (aborts if not)
public fun assert_admin(registry: &AdminRegistry, ctx: &TxContext) {
    assert!(is_admin(registry, ctx.sender()), ENotAdmin);
}

/// Add a new admin (only existing admin can call)
public entry fun add_admin(
    registry: &mut AdminRegistry,
    new_admin: address,
    ctx: &mut TxContext,
) {
    // Only existing admin can add new admins
    assert_admin(registry, ctx);

    // Check not already admin
    assert!(!table::contains(&registry.admins, new_admin), EAlreadyAdmin);

    // Add to admin table
    table::add(&mut registry.admins, new_admin, true);

    event::emit(AdminAdded {
        admin_address: new_admin,
        added_by: ctx.sender(),
        timestamp: ctx.epoch_timestamp_ms(),
    });
}

/// Remove an admin (only super admin can call)
public entry fun remove_admin(
    registry: &mut AdminRegistry,
    admin_to_remove: address,
    ctx: &mut TxContext,
) {
    // Only super admin can remove admins
    assert!(ctx.sender() == registry.super_admin, ENotAdmin);

    // Can't remove super admin
    assert!(admin_to_remove != registry.super_admin, ENotAdmin);

    // Remove from admin table
    if (table::contains(&registry.admins, admin_to_remove)) {
        table::remove(&mut registry.admins, admin_to_remove);
    };

    event::emit(AdminRemoved {
        admin_address: admin_to_remove,
        removed_by: ctx.sender(),
        timestamp: ctx.epoch_timestamp_ms(),
    });
}

/// Get super admin address
public fun get_super_admin(registry: &AdminRegistry): address {
    registry.super_admin
}

/// Get all admin addresses (view function)
public fun get_all_admins(registry: &AdminRegistry): vector<address> {
    // Note: In production, this would be expensive for many admins
    // Consider using an index or off-chain indexing
    let mut admins = vector::empty<address>();

    // Since we can't iterate Table directly, this is a limitation
    // In practice, emit events and index off-chain
    // For now, just return super admin
    vector::push_back(&mut admins, registry.super_admin);

    admins
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

#[test_only]
public fun is_admin_for_testing(registry: &AdminRegistry, addr: address): bool {
    is_admin(registry, addr)
}
