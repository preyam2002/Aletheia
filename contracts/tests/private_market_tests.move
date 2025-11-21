/// Tests for Private Market with Nautilus TEE integration
#[test_only]
module aletheia::private_market_tests;

use sui::test_scenario::{Self as ts, Scenario};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use sui::test_utils;
use std::string;

use aletheia::private_market::{
    Self,
    PrivateMarket,
    EnclaveConfig,
    RegisteredEnclave,
    EnclaveAdminCap,
};

// Test addresses
const ADMIN: address = @0xAD;
const CREATOR: address = @0xC1;
const TRADER1: address = @0xT1;
const TRADER2: address = @0xT2;

// Test constants
const ONE_SUI: u64 = 1_000_000_000;
const LIQUIDITY_PARAM: u64 = 1_000_000_000; // 1 SUI

#[test]
fun test_create_enclave_config() {
    let mut scenario = ts::begin(ADMIN);

    // Create admin cap
    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = private_market::create_enclave_admin_cap(ts::ctx(&mut scenario));

        // Create enclave config
        private_market::create_enclave_config(
            &cap,
            string::utf8(b"Aletheia TEE"),
            vector[1, 2, 3], // mock PCR0
            vector[4, 5, 6], // mock PCR1
            vector[7, 8, 9], // mock PCR2
            ts::ctx(&mut scenario),
        );

        transfer::public_transfer(cap, ADMIN);
    };

    // Verify config was created
    ts::next_tx(&mut scenario, ADMIN);
    {
        assert!(ts::has_most_recent_shared<EnclaveConfig>(), 0);
    };

    ts::end(scenario);
}

#[test]
fun test_register_enclave() {
    let mut scenario = ts::begin(ADMIN);

    // Setup: Create config
    setup_enclave_config(&mut scenario);

    // Register enclave
    ts::next_tx(&mut scenario, ADMIN);
    {
        let config = ts::take_shared<EnclaveConfig>(&scenario);

        // Mock enclave public key (32 bytes for Ed25519)
        let enclave_pk = vector[
            0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
            0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10,
            0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18,
            0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20,
        ];

        private_market::register_enclave(
            &config,
            enclave_pk,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(config);
    };

    // Verify enclave was registered
    ts::next_tx(&mut scenario, ADMIN);
    {
        assert!(ts::has_most_recent_shared<RegisteredEnclave>(), 0);
    };

    ts::end(scenario);
}

#[test]
fun test_create_private_market() {
    let mut scenario = ts::begin(ADMIN);

    // Setup
    setup_enclave_config(&mut scenario);

    // Create market
    ts::next_tx(&mut scenario, CREATOR);
    {
        let config = ts::take_shared<EnclaveConfig>(&scenario);
        let funding = coin::mint_for_testing<SUI>(10 * ONE_SUI, ts::ctx(&mut scenario));

        private_market::create_private_market(
            string::utf8(b"Will BTC reach $100k?"),
            vector[string::utf8(b"YES"), string::utf8(b"NO")],
            1000000000000, // close time
            2000000000000, // resolve time
            string::utf8(b"walrus_cid"),
            LIQUIDITY_PARAM,
            funding,
            &config,
            vector[@0x1, @0x2, @0x3], // SEAL key servers
            vector[vector[1, 2, 3], vector[4, 5, 6], vector[7, 8, 9]], // SEAL public keys
            2, // threshold
            ts::ctx(&mut scenario),
        );

        ts::return_shared(config);
    };

    // Verify market was created
    ts::next_tx(&mut scenario, CREATOR);
    {
        assert!(ts::has_most_recent_shared<PrivateMarket>(), 0);

        let market = ts::take_shared<PrivateMarket>(&scenario);

        // Check initial state
        let probs = private_market::get_probabilities(&market);
        assert!(probs.length() == 2, 1);
        assert!(*probs.borrow(0) == 5000, 2); // 50%
        assert!(*probs.borrow(1) == 5000, 3); // 50%

        assert!(private_market::get_total_volume(&market) == 0, 4);
        assert!(private_market::get_trade_count(&market) == 0, 5);
        assert!(!private_market::is_resolved(&market), 6);

        ts::return_shared(market);
    };

    ts::end(scenario);
}

#[test]
fun test_submit_encrypted_trade() {
    let mut scenario = ts::begin(ADMIN);

    // Setup
    setup_enclave_config(&mut scenario);
    setup_private_market(&mut scenario);

    // Submit encrypted trade
    ts::next_tx(&mut scenario, TRADER1);
    {
        let mut market = ts::take_shared<PrivateMarket>(&scenario);
        let payment = coin::mint_for_testing<SUI>(ONE_SUI, ts::ctx(&mut scenario));

        // Mock encrypted data (would be SEAL encrypted in production)
        let encrypted_data = vector[0x00, 0x01, 0x02, 0x03];
        let encryption_id = vector[0x10, 0x11, 0x12, 0x13];

        private_market::submit_encrypted_trade(
            &mut market,
            encrypted_data,
            encryption_id,
            payment,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(market);
    };

    // Market state should NOT change yet (TEE processes async)
    ts::next_tx(&mut scenario, TRADER1);
    {
        let market = ts::take_shared<PrivateMarket>(&scenario);

        // Volume should still be 0 (TEE hasn't processed)
        // But balance increased from payment
        assert!(private_market::get_total_volume(&market) == 0, 0);
        assert!(private_market::get_trade_count(&market) == 0, 1);

        ts::return_shared(market);
    };

    ts::end(scenario);
}

#[test]
fun test_seal_approve() {
    let mut scenario = ts::begin(ADMIN);

    // Setup
    setup_enclave_config(&mut scenario);
    setup_private_market(&mut scenario);
    setup_registered_enclave(&mut scenario);

    // Test seal_approve
    ts::next_tx(&mut scenario, ADMIN);
    {
        let market = ts::take_shared<PrivateMarket>(&scenario);
        let config = ts::take_shared<EnclaveConfig>(&scenario);
        let enclave = ts::take_shared<RegisteredEnclave>(&scenario);

        // Should return true for valid enclave
        let approved = private_market::seal_approve(&market, &enclave, &config);
        assert!(approved, 0);

        ts::return_shared(market);
        ts::return_shared(config);
        ts::return_shared(enclave);
    };

    ts::end(scenario);
}

#[test]
fun test_multi_outcome_market() {
    let mut scenario = ts::begin(ADMIN);

    // Setup
    setup_enclave_config(&mut scenario);

    // Create 4-outcome market
    ts::next_tx(&mut scenario, CREATOR);
    {
        let config = ts::take_shared<EnclaveConfig>(&scenario);
        let funding = coin::mint_for_testing<SUI>(10 * ONE_SUI, ts::ctx(&mut scenario));

        private_market::create_private_market(
            string::utf8(b"Who will win the election?"),
            vector[
                string::utf8(b"Candidate A"),
                string::utf8(b"Candidate B"),
                string::utf8(b"Candidate C"),
                string::utf8(b"Candidate D"),
            ],
            1000000000000,
            2000000000000,
            string::utf8(b"walrus_cid"),
            LIQUIDITY_PARAM,
            funding,
            &config,
            vector[@0x1, @0x2],
            vector[vector[1, 2], vector[3, 4]],
            2,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(config);
    };

    // Verify
    ts::next_tx(&mut scenario, CREATOR);
    {
        let market = ts::take_shared<PrivateMarket>(&scenario);

        assert!(private_market::get_outcome_count(&market) == 4, 0);

        let probs = private_market::get_probabilities(&market);
        assert!(probs.length() == 4, 1);
        // Each should be ~25% (2500 basis points)
        assert!(*probs.borrow(0) == 2500, 2);

        ts::return_shared(market);
    };

    ts::end(scenario);
}

// ========== Helper Functions ==========

fun setup_enclave_config(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    {
        let cap = private_market::create_enclave_admin_cap(ts::ctx(scenario));

        private_market::create_enclave_config(
            &cap,
            string::utf8(b"Test TEE"),
            vector[1, 2, 3],
            vector[4, 5, 6],
            vector[7, 8, 9],
            ts::ctx(scenario),
        );

        transfer::public_transfer(cap, ADMIN);
    };
}

fun setup_private_market(scenario: &mut Scenario) {
    ts::next_tx(scenario, CREATOR);
    {
        let config = ts::take_shared<EnclaveConfig>(scenario);
        let funding = coin::mint_for_testing<SUI>(10 * ONE_SUI, ts::ctx(scenario));

        private_market::create_private_market(
            string::utf8(b"Test Market"),
            vector[string::utf8(b"YES"), string::utf8(b"NO")],
            1000000000000,
            2000000000000,
            string::utf8(b"test_cid"),
            LIQUIDITY_PARAM,
            funding,
            &config,
            vector[@0x1, @0x2],
            vector[vector[1, 2], vector[3, 4]],
            2,
            ts::ctx(scenario),
        );

        ts::return_shared(config);
    };
}

fun setup_registered_enclave(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    {
        let config = ts::take_shared<EnclaveConfig>(scenario);

        let enclave_pk = vector[
            0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
            0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10,
            0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18,
            0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20,
        ];

        private_market::register_enclave(
            &config,
            enclave_pk,
            ts::ctx(scenario),
        );

        ts::return_shared(config);
    };
}
