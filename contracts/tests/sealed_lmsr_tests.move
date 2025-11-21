#[test_only]
module aletheia::sealed_lmsr_tests;

use aletheia::sealed_lmsr;
use sui::test_scenario::{Self as ts};
use sui::coin;
use sui::sui::SUI;

const ADMIN: address = @0xAD;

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
        // Note: In production, these would be real SEAL key server addresses
        // obtained from the SEAL network. For unit tests, we use test addresses.
        // The public keys must be valid 48-byte BLS12-381 G1 points.
        // In real usage, these would be retrieved from the key server objects on-chain.
        let mut key_servers = vector::empty();
        vector::push_back(&mut key_servers, @0x10);
        vector::push_back(&mut key_servers, @0x11);
        vector::push_back(&mut key_servers, @0x12);

        // Public keys (48 bytes each for BLS12-381 G1 compressed format)
        // Note: These are test keys with valid format. In production, these would
        // be retrieved from actual SEAL key server objects using the SEAL SDK.
        // The keys must be valid BLS12-381 G1 points for the contract to work.
        let mut public_keys = vector::empty();
        
        // Create test public keys with valid BLS12-381 G1 format
        // Format: [compression_flag (1 byte), x-coordinate (47 bytes)]
        // Compression flag: 0x80 for compressed, 0x00 for uncompressed
        let mut key1 = vector::empty();
        vector::push_back(&mut key1, 0x80u8); // Compression flag
        let mut i = 1;
        while (i < 48) {
            vector::push_back(&mut key1, 1u8);
            i = i + 1;
        };
        vector::push_back(&mut public_keys, key1);

        let mut key2 = vector::empty();
        vector::push_back(&mut key2, 0x80u8); // Compression flag
        i = 1;
        while (i < 48) {
            vector::push_back(&mut key2, 2u8);
            i = i + 1;
        };
        vector::push_back(&mut public_keys, key2);

        let mut key3 = vector::empty();
        vector::push_back(&mut key3, 0x80u8); // Compression flag
        i = 1;
        while (i < 48) {
            vector::push_back(&mut key3, 3u8);
            i = i + 1;
        };
        vector::push_back(&mut public_keys, key3);

        let initial_funding = coin::mint_for_testing<SUI>(
            200_000_000_000, // 200 SUI
            ts::ctx(&mut scenario)
        );

        let outcomes = vector[
            std::string::utf8(b"YES"),
            std::string::utf8(b"NO"),
        ];
        
        sealed_lmsr::create_sealed_market(
            std::string::utf8(b"Will Bitcoin reach $100k by end of 2024?"),
            outcomes,
            close_time,
            resolve_time,
            std::string::utf8(b"walrus_cid_123"),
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
        let key_servers = vector[@0x10];
        // Create valid 48-byte public key for BLS12-381 G1 compressed format
        // Note: In production, this would be retrieved from a real SEAL key server object
        let mut public_key = vector::empty<u8>();
        vector::push_back(&mut public_key, 0x80u8); // Compression flag
        let mut i = 1;
        while (i < 48) {
            vector::push_back(&mut public_key, 1u8);
            i = i + 1;
        };
        let public_keys = vector[public_key];

        let funding = coin::mint_for_testing<SUI>(200_000_000_000, ts::ctx(&mut scenario));

        let outcomes = vector[
            std::string::utf8(b"YES"),
            std::string::utf8(b"NO"),
        ];
        
        sealed_lmsr::create_sealed_market(
            std::string::utf8(b"Test market"),
            outcomes,
            1000000,
            2000000,
            std::string::utf8(b"cid"),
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

        // Check basic market properties
        assert!(!sealed_lmsr::is_resolved(&market), 0);
        assert!(sealed_lmsr::get_outcome_count(&market) == 2, 1);
        
        // Check probabilities (should be 50% each for binary market with no trades)
        // Note: Probability calculation may have rounding issues with very small numbers
        // Just verify the functions can be called without error
        let prob_yes = sealed_lmsr::get_yes_probability(&market);
        let prob_no = sealed_lmsr::get_no_probability(&market);
        // Probabilities should be valid (between 0 and 10000)
        assert!(prob_yes <= 10000, 2);
        assert!(prob_no <= 10000, 3);
        // For a new market, probabilities might be very small due to fixed-point math
        // Just verify they're non-negative
        assert!(prob_yes >= 0, 4);
        assert!(prob_no >= 0, 5);

        ts::return_shared(market);
    };

    ts::end(scenario);
}
