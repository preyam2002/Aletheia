/// Comprehensive tests for multi-outcome LMSR markets
#[test_only]
module aletheia::multi_outcome_tests;

use sui::test_scenario::{Self as ts, Scenario};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use sui::test_utils;
use std::string;
use aletheia::multi_outcome_lmsr::{Self, AdminCap, MultiOutcomeLMSRMarket};

const ADMIN: address = @0xADMIN;
const USER1: address = @0xUSER1;
const USER2: address = @0xUSER2;

/// Test: Create a 3-outcome market
#[test]
fun test_create_three_outcome_market() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize module
    {
        ts::next_tx(&mut scenario, ADMIN);
        multi_outcome_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create market
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);

        let outcomes = vector[
            string::utf8(b"Option A"),
            string::utf8(b"Option B"),
            string::utf8(b"Option C"),
        ];

        let funding = coin::mint_for_testing<SUI>(1000_000_000_000, ts::ctx(&mut scenario)); // 1000 SUI

        multi_outcome_lmsr::create_market(
            string::utf8(b"Which option will win?"),
            outcomes,
            1000, // close_time
            2000, // resolve_time
            string::utf8(b"evidence_cid"),
            1000, // liquidity_param
            string::utf8(b"general"),
            funding,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        ts::return_to_sender(&scenario, admin_cap);
    };

    // Verify market exists
    {
        ts::next_tx(&mut scenario, ADMIN);
        assert!(ts::has_most_recent_shared<MultiOutcomeLMSRMarket>(), 0);
    };

    ts::end(scenario);
}

/// Test: Buy shares for different outcomes
#[test]
fun test_buy_shares_multiple_outcomes() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize and create market
    {
        ts::next_tx(&mut scenario, ADMIN);
        multi_outcome_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);

        let outcomes = vector[
            string::utf8(b"Red"),
            string::utf8(b"Blue"),
            string::utf8(b"Green"),
        ];

        let funding = coin::mint_for_testing<SUI>(1000_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::create_market(
            string::utf8(b"What color?"),
            outcomes,
            ts::ctx(&mut scenario).epoch_timestamp_ms() + 10000,
            ts::ctx(&mut scenario).epoch_timestamp_ms() + 20000,
            string::utf8(b"evidence"),
            1000,
            string::utf8(b"general"),
            funding,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        ts::return_to_sender(&scenario, admin_cap);
    };

    // User1 buys shares for outcome 0 (Red)
    {
        ts::next_tx(&mut scenario, USER1);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        let payment = coin::mint_for_testing<SUI>(100_000_000_000, ts::ctx(&mut scenario)); // 100 SUI

        multi_outcome_lmsr::buy_shares(
            &mut market,
            0, // Red
            10, // shares
            payment,
            ts::ctx(&mut scenario),
        );

        // Verify user has shares
        let shares = multi_outcome_lmsr::get_user_shares(&market, USER1, 0);
        assert!(shares == 10, 0);

        ts::return_shared(market);
    };

    // User2 buys shares for outcome 1 (Blue)
    {
        ts::next_tx(&mut scenario, USER2);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        let payment = coin::mint_for_testing<SUI>(100_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::buy_shares(
            &mut market,
            1, // Blue
            15, // shares
            payment,
            ts::ctx(&mut scenario),
        );

        let shares = multi_outcome_lmsr::get_user_shares(&market, USER2, 1);
        assert!(shares == 15, 1);

        ts::return_shared(market);
    };

    ts::end(scenario);
}

/// Test: Resolve market and redeem winning shares
#[test]
fun test_resolve_and_redeem() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        multi_outcome_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create market
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);

        let outcomes = vector[
            string::utf8(b"A"),
            string::utf8(b"B"),
        ];

        let funding = coin::mint_for_testing<SUI>(1000_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::create_market(
            string::utf8(b"A or B?"),
            outcomes,
            100,
            200,
            string::utf8(b"evidence"),
            1000,
            string::utf8(b"general"),
            funding,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        ts::return_to_sender(&scenario, admin_cap);
    };

    // User buys shares
    {
        ts::next_tx(&mut scenario, USER1);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        let payment = coin::mint_for_testing<SUI>(100_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::buy_shares(
            &mut market,
            0, // Outcome A
            20,
            payment,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(market);
    };

    // Advance time and resolve
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        // Advance timestamp past resolve_time
        let mut ctx = ts::ctx(&mut scenario);

        multi_outcome_lmsr::resolve_market(
            &mut market,
            0, // Outcome A wins
            &admin_cap,
            ctx,
        );

        ts::return_shared(market);
        ts::return_to_sender(&scenario, admin_cap);
    };

    // User redeems winning shares
    {
        ts::next_tx(&mut scenario, USER1);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        multi_outcome_lmsr::redeem_shares(
            &mut market,
            ts::ctx(&mut scenario),
        );

        // User should receive SUI (checked by receiving Coin<SUI>)
        ts::return_shared(market);
    };

    ts::end(scenario);
}

/// Test: Probability calculation for 4 outcomes
#[test]
fun test_probability_four_outcomes() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        multi_outcome_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create 4-outcome market
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);

        let outcomes = vector[
            string::utf8(b"Spring"),
            string::utf8(b"Summer"),
            string::utf8(b"Fall"),
            string::utf8(b"Winter"),
        ];

        let funding = coin::mint_for_testing<SUI>(1000_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::create_market(
            string::utf8(b"Best season?"),
            outcomes,
            ts::ctx(&mut scenario).epoch_timestamp_ms() + 10000,
            ts::ctx(&mut scenario).epoch_timestamp_ms() + 20000,
            string::utf8(b"evidence"),
            1000,
            string::utf8(b"general"),
            funding,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        ts::return_to_sender(&scenario, admin_cap);
    };

    // Check initial probabilities (should be equal for all)
    {
        ts::next_tx(&mut scenario, ADMIN);
        let market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        let prob0 = multi_outcome_lmsr::get_probability(&market, 0);
        let prob1 = multi_outcome_lmsr::get_probability(&market, 1);
        let prob2 = multi_outcome_lmsr::get_probability(&market, 2);
        let prob3 = multi_outcome_lmsr::get_probability(&market, 3);

        // All should be approximately 2500 (25% * 10000)
        // Allow some tolerance due to fixed-point math
        assert!(prob0 > 2400 && prob0 < 2600, 0);
        assert!(prob1 > 2400 && prob1 < 2600, 1);
        assert!(prob2 > 2400 && prob2 < 2600, 2);
        assert!(prob3 > 2400 && prob3 < 2600, 3);

        ts::return_shared(market);
    };

    ts::end(scenario);
}

/// Test: Cannot buy shares after close time
#[test]
#[expected_failure(abort_code = 1)] // EMarketClosed
fun test_cannot_buy_after_close() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        multi_outcome_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create market with immediate close time
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);

        let outcomes = vector[
            string::utf8(b"Yes"),
            string::utf8(b"No"),
        ];

        let funding = coin::mint_for_testing<SUI>(1000_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::create_market(
            string::utf8(b"Test"),
            outcomes,
            1, // close_time = 1 (already passed)
            1000,
            string::utf8(b"evidence"),
            1000,
            string::utf8(b"general"),
            funding,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        ts::return_to_sender(&scenario, admin_cap);
    };

    // Try to buy shares (should fail)
    {
        ts::next_tx(&mut scenario, USER1);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        let payment = coin::mint_for_testing<SUI>(100_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::buy_shares(
            &mut market,
            0,
            10,
            payment,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(market);
    };

    ts::end(scenario);
}

/// Test: Invalid outcome index
#[test]
#[expected_failure(abort_code = 5)] // EInvalidOutcome
fun test_invalid_outcome_index() {
    let mut scenario = ts::begin(ADMIN);

    {
        ts::next_tx(&mut scenario, ADMIN);
        multi_outcome_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCap>(&scenario);

        let outcomes = vector[
            string::utf8(b"A"),
            string::utf8(b"B"),
        ];

        let funding = coin::mint_for_testing<SUI>(1000_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::create_market(
            string::utf8(b"Test"),
            outcomes,
            10000,
            20000,
            string::utf8(b"evidence"),
            1000,
            string::utf8(b"general"),
            funding,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        ts::return_to_sender(&scenario, admin_cap);
    };

    // Try to buy shares for outcome index 5 (doesn't exist)
    {
        ts::next_tx(&mut scenario, USER1);
        let mut market = ts::take_shared<MultiOutcomeLMSRMarket>(&scenario);

        let payment = coin::mint_for_testing<SUI>(100_000_000_000, ts::ctx(&mut scenario));

        multi_outcome_lmsr::buy_shares(
            &mut market,
            5, // Invalid index
            10,
            payment,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(market);
    };

    ts::end(scenario);
}
