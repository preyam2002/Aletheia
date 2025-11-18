#[test_only]
module aletheia::sealed_lmsr_tests;

use aletheia::sealed_lmsr;
use sui::test_scenario::{Self as ts, Scenario};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use sui::test_utils;

const ADMIN: address = @0xAD;
const TRADER1: address = @0xA1;
const TRADER2: address = @0xA2;

#[test]
fun test_create_sealed_market() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        sealed_lmsr::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create sealed market
    ts::next_tx(&mut scenario, ADMIN);
    {
        let liquidity_param = 100_000_000_000; // 100 SUI
        let close_time = 1000000;
        let resolve_time = 2000000;

        // Key servers setup
        let mut key_servers = vector::empty();
        vector::push_back(&mut key_servers, @0xKEY1);
        vector::push_back(&mut key_servers, @0xKEY2);
        vector::push_back(&mut key_servers, @0xKEY3);

        // Mock public keys (48 bytes each for BLS12-381 G1)
        let mut public_keys = vector::empty();
        let mut key1 = vector::empty();
        let mut i = 0;
        while (i < 48) {
            vector::push_back(&mut key1, 1u8);
            i = i + 1;
        };
        vector::push_back(&mut public_keys, key1);

        let mut key2 = vector::empty();
        i = 0;
        while (i < 48) {
            vector::push_back(&mut key2, 2u8);
            i = i + 1;
        };
        vector::push_back(&mut public_keys, key2);

        let mut key3 = vector::empty();
        i = 0;
        while (i < 48) {
            vector::push_back(&mut key3, 3u8);
            i = i + 1;
        };
        vector::push_back(&mut public_keys, key3);

        let initial_funding = coin::mint_for_testing<SUI>(
            200_000_000_000, // 200 SUI
            ts::ctx(&mut scenario)
        );

        sealed_lmsr::create_sealed_market(
            b"Will Bitcoin reach $100k by end of 2024?".to_string(),
            close_time,
            resolve_time,
            b"walrus_cid_123".to_string(),
            liquidity_param,
            initial_funding,
            key_servers,
            public_keys,
            2, // threshold: 2 out of 3
            ts::ctx(&mut scenario),
        );
    };

    ts::end(scenario);
}

#[test]
fun test_sealed_market_state() {
    let mut scenario = ts::begin(ADMIN);

    sealed_lmsr::init_for_testing(ts::ctx(&mut scenario));

    // Create market (simplified setup)
    ts::next_tx(&mut scenario, ADMIN);
    {
        let liquidity_param = 100_000_000_000;
        let key_servers = vector[@0xKEY1];
        let public_keys = vector[vector[1u8, 2u8, 3u8]];

        let funding = coin::mint_for_testing<SUI>(200_000_000_000, ts::ctx(&mut scenario));

        sealed_lmsr::create_sealed_market(
            b"Test market".to_string(),
            1000000,
            2000000,
            b"cid".to_string(),
            liquidity_param,
            funding,
            key_servers,
            public_keys,
            1,
            ts::ctx(&mut scenario),
        );
    };

    // Check market state
    ts::next_tx(&mut scenario, ADMIN);
    {
        let market = ts::take_shared<sealed_lmsr::SealedLMSRMarket>(&scenario);

        let (q_yes, q_no, probability, is_resolved) = sealed_lmsr::get_market_state(&market);

        assert!(q_yes == 0, 0);
        assert!(q_no == 0, 0);
        assert!(probability == 5000, 0); // 50% in basis points
        assert!(!is_resolved, 0);

        ts::return_shared(market);
    };

    ts::end(scenario);
}
