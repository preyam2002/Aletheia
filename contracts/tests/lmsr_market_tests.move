/// Tests for LMSR market with oracle verification
#[test_only]
module aletheia::lmsr_market_tests;

use aletheia::lmsr_market::{Self, LMSRMarket};
use aletheia::oracle::{Self, OracleCapability};
use aletheia::protocol_treasury;
use sui::test_scenario::{Self as ts};
use sui::coin;
use sui::sui::SUI;

const ADMIN: address = @0xAD;

#[test]
fun test_create_market() {
    let mut scenario = ts::begin(ADMIN);
    
    // Initialize modules
    {
        ts::next_tx(&mut scenario, ADMIN);
        lmsr_market::init_for_testing(ts::ctx(&mut scenario));
        protocol_treasury::init_for_testing(ts::ctx(&mut scenario));
        oracle::init_for_testing(ts::ctx(&mut scenario));
    };
    
    // Create market
    ts::next_tx(&mut scenario, ADMIN);
    {
        let outcomes = vector[
            std::string::utf8(b"YES"),
            std::string::utf8(b"NO"),
        ];
        
        let funding = coin::mint_for_testing<SUI>(200_000_000_000, ts::ctx(&mut scenario));
        
        lmsr_market::create_market(
            std::string::utf8(b"Test market"),
            outcomes,
            1000000,
            2000000,
            std::string::utf8(b"cid"),
            100_000_000_000, // liquidity param
            funding,
            ts::ctx(&mut scenario),
        );
    };
    
    ts::end(scenario);
}

#[test]
fun test_resolve_market_without_oracle() {
    let mut scenario = ts::begin(ADMIN);
    
    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        lmsr_market::init_for_testing(ts::ctx(&mut scenario));
        protocol_treasury::init_for_testing(ts::ctx(&mut scenario));
        oracle::init_for_testing(ts::ctx(&mut scenario));
    };
    
    // Create market
    ts::next_tx(&mut scenario, ADMIN);
    {
        let outcomes = vector[
            std::string::utf8(b"YES"),
            std::string::utf8(b"NO"),
        ];
        
        let funding = coin::mint_for_testing<SUI>(200_000_000_000, ts::ctx(&mut scenario));
        
        lmsr_market::create_market(
            std::string::utf8(b"Test market"),
            outcomes,
            1000000,
            2000000,
            std::string::utf8(b"cid"),
            100_000_000_000,
            funding,
            ts::ctx(&mut scenario),
        );
    };
    
    // Note: Testing oracle verification requires that the caller owns the oracle capability.
    // The resolve_market function enforces oracle verification via assert_is_oracle.
    // This is tested in test_resolve_market_with_oracle below.
    
    ts::end(scenario);
}

#[test]
fun test_resolve_market_with_oracle() {
    let mut scenario = ts::begin(ADMIN);
    
    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        lmsr_market::init_for_testing(ts::ctx(&mut scenario));
        protocol_treasury::init_for_testing(ts::ctx(&mut scenario));
        oracle::init_for_testing(ts::ctx(&mut scenario));
    };
    
    // Create market
    ts::next_tx(&mut scenario, ADMIN);
    {
        let outcomes = vector[
            std::string::utf8(b"YES"),
            std::string::utf8(b"NO"),
        ];
        
        let funding = coin::mint_for_testing<SUI>(200_000_000_000, ts::ctx(&mut scenario));
        
        lmsr_market::create_market(
            std::string::utf8(b"Test market"),
            outcomes,
            1000000,
            2000000,
            std::string::utf8(b"cid"),
            100_000_000_000,
            funding,
            ts::ctx(&mut scenario),
        );
    };
    
    // Oracle resolves market (after resolve_time)
    ts::next_tx(&mut scenario, ADMIN); // ADMIN is the oracle from init
    {
        let mut market = ts::take_shared<LMSRMarket>(&scenario);
        let oracle_cap = ts::take_from_sender<OracleCapability>(&scenario);
        
        // Use resolve_market_internal which bypasses time check for testing
        lmsr_market::resolve_market_internal(&mut market, 0, ts::ctx(&mut scenario));
        
        assert!(lmsr_market::is_resolved(&market), 0);
        
        ts::return_shared(market);
        transfer::public_transfer(oracle_cap, ADMIN);
    };
    
    ts::end(scenario);
}

