/// Comprehensive tests for admin management system
#[test_only]
module aletheia::admin_tests;

use sui::test_scenario::{Self as ts};
use aletheia::admin::{Self, AdminRegistry};

const SUPER_ADMIN: address = @0x1;
const ADMIN1: address = @0x2;
const ADMIN2: address = @0x3;
const USER: address = @0x4;

/// Test: Initialize admin registry
#[test]
fun test_init_admin_registry() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Verify registry exists and super admin is set
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let registry = ts::take_shared<AdminRegistry>(&scenario);

        assert!(admin::get_super_admin(&registry) == SUPER_ADMIN, 0);
        assert!(admin::is_admin_for_testing(&registry, SUPER_ADMIN), 1);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Add new admin
#[test]
fun test_add_admin() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Add new admin
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        // Verify ADMIN1 is now admin
        assert!(admin::is_admin_for_testing(&registry, ADMIN1), 0);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Admin can add another admin
#[test]
fun test_admin_can_add_admin() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Super admin adds ADMIN1
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    // ADMIN1 adds ADMIN2
    {
        ts::next_tx(&mut scenario, ADMIN1);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN2, ts::ctx(&mut scenario));

        // Verify ADMIN2 is now admin
        assert!(admin::is_admin_for_testing(&registry, ADMIN2), 0);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Non-admin cannot add admin
#[test]
#[expected_failure(abort_code = aletheia::admin::ENotAdmin)]
fun test_non_admin_cannot_add() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Regular user tries to add admin (should fail)
    {
        ts::next_tx(&mut scenario, USER);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Cannot add same admin twice
#[test]
#[expected_failure(abort_code = aletheia::admin::EAlreadyAdmin)]
fun test_cannot_add_duplicate_admin() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Add ADMIN1
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    // Try to add ADMIN1 again (should fail)
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Remove admin (only super admin)
#[test]
fun test_remove_admin() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Add ADMIN1
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    // Remove ADMIN1
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::remove_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        // Verify ADMIN1 is no longer admin
        assert!(!admin::is_admin_for_testing(&registry, ADMIN1), 0);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Regular admin cannot remove admin
#[test]
#[expected_failure(abort_code = aletheia::admin::ENotAdmin)]
fun test_admin_cannot_remove() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Add ADMIN1 and ADMIN2
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));
        admin::add_admin(&mut registry, ADMIN2, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    // ADMIN1 tries to remove ADMIN2 (should fail - only super admin can remove)
    {
        ts::next_tx(&mut scenario, ADMIN1);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::remove_admin(&mut registry, ADMIN2, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Cannot remove super admin
#[test]
#[expected_failure(abort_code = aletheia::admin::ENotAdmin)]
fun test_cannot_remove_super_admin() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Super admin tries to remove themselves (should fail)
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::remove_admin(&mut registry, SUPER_ADMIN, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Check admin status
#[test]
fun test_is_admin_check() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Check various addresses
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let registry = ts::take_shared<AdminRegistry>(&scenario);

        // Super admin should be admin
        assert!(admin::is_admin_for_testing(&registry, SUPER_ADMIN), 0);

        // Regular users should not be admin
        assert!(!admin::is_admin_for_testing(&registry, USER), 1);
        assert!(!admin::is_admin_for_testing(&registry, ADMIN1), 2);

        ts::return_shared(registry);
    };

    // Add ADMIN1
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let mut registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::add_admin(&mut registry, ADMIN1, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    // Check again
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let registry = ts::take_shared<AdminRegistry>(&scenario);

        assert!(admin::is_admin_for_testing(&registry, SUPER_ADMIN), 3);
        assert!(admin::is_admin_for_testing(&registry, ADMIN1), 4);
        assert!(!admin::is_admin_for_testing(&registry, ADMIN2), 5);
        assert!(!admin::is_admin_for_testing(&registry, USER), 6);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Assert admin functionality
#[test]
fun test_assert_admin_success() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Super admin asserts admin (should succeed)
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        let registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::assert_admin(&registry, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Assert admin fails for non-admin
#[test]
#[expected_failure(abort_code = aletheia::admin::ENotAdmin)]
fun test_assert_admin_failure() {
    let mut scenario = ts::begin(SUPER_ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, SUPER_ADMIN);
        admin::init_for_testing(ts::ctx(&mut scenario));
    };

    // Regular user asserts admin (should fail)
    {
        ts::next_tx(&mut scenario, USER);
        let registry = ts::take_shared<AdminRegistry>(&scenario);

        admin::assert_admin(&registry, ts::ctx(&mut scenario));

        ts::return_shared(registry);
    };

    ts::end(scenario);
}
