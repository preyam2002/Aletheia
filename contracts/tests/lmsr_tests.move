#[test_only]
module aletheia::lmsr_tests;

use aletheia::lmsr_simple::{Self, SimpleLMSRMarket, ProtocolTreasury};
use std::string;
use sui::coin;
use sui::sui::SUI;
use sui::test_scenario::{Self as ts};

const ADMIN: address = @0xAD;
const USER: address = @0xA1;

#[test]
fun test_calculate_cost_values() {
    // For b=0.01 SUI (10_000_000 MIST), base cost should be ~0.007 SUI
    let base = lmsr_simple::calculate_cost_for_testing(10_000_000, 0, 0);
    assert!(base > 0 && base < 10_000_000, base);
    
    // After buying 0.01 YES, cost should increase slightly
    let after = lmsr_simple::calculate_cost_for_testing(10_000_000, 10_000_000, 0);
    assert!(after > base, after);
    
    let diff = after - base;
    // The incremental cost should be less than the quantity purchased
    assert!(diff < 10_000_000, diff);
}

#[test]
fun test_buy_yes_small_trade_succeeds() {
    let mut scenario = ts::begin(ADMIN);

    // Create and share protocol treasury
    ts::next_tx(&mut scenario, ADMIN);
    {
        let treasury = lmsr_simple::create_treasury_for_testing(ts::ctx(&mut scenario));
        lmsr_simple::share_treasury_for_testing(treasury);
    };

    // Create market with b=0.01, which requires ~0.007 SUI initial funding
    // We provide 10_000_000 MIST (0.01 SUI) which should be sufficient
    ts::next_tx(&mut scenario, ADMIN);
    {
        let statement = string::utf8(b"Small trade regression");
        let walrus_cid = string::utf8(b"cid");
        let liquidity_param = 10_000_000; // b = 0.01 SUI in MIST
        let initial_funding = coin::mint_for_testing<SUI>(10_000_000, ts::ctx(&mut scenario));
        let close_time = 1000000;
        let resolve_time = 2000000;

        lmsr_simple::create_market(
            statement,
            close_time,
            resolve_time,
            walrus_cid,
            liquidity_param,
            initial_funding,
            ts::ctx(&mut scenario),
        );
    };

    let mut _price_paid = 0u64;
    let mut _fee_paid = 0u64;

    ts::next_tx(&mut scenario, USER);
    {
        let mut market = ts::take_shared<SimpleLMSRMarket>(&scenario);
        let mut treasury = ts::take_shared<ProtocolTreasury>(&scenario);
        let payment = coin::mint_for_testing<SUI>(10_000_000, ts::ctx(&mut scenario));

        let liquidity = lmsr_simple::market_liquidity_for_testing(&market);
        let before_cost = lmsr_simple::calculate_cost_for_testing(
            liquidity,
            lmsr_simple::market_q_yes_for_testing(&market),
            lmsr_simple::market_q_no_for_testing(&market),
        );
        let after_cost = lmsr_simple::calculate_cost_for_testing(
            liquidity,
            lmsr_simple::market_q_yes_for_testing(&market) + 10_000_000,
            lmsr_simple::market_q_no_for_testing(&market),
        );
        assert!(after_cost >= before_cost, 4);

        let before_market_balance = lmsr_simple::market_balance_for_testing(&market);
        let before_treasury_balance = lmsr_simple::treasury_balance_for_testing(&treasury);

        lmsr_simple::buy_yes(
            &mut market,
            &mut treasury,
            10_000_000, // quantity in MIST (0.01 SUI)
            payment,
            ts::ctx(&mut scenario),
        );

        _price_paid = lmsr_simple::market_balance_for_testing(&market) - before_market_balance;
        _fee_paid = lmsr_simple::treasury_balance_for_testing(&treasury) - before_treasury_balance;

        assert!(lmsr_simple::get_user_yes_shares(&market, USER) == 10_000_000, 0);

        ts::return_shared(market);
        ts::return_shared(treasury);
    };

    // Ensure price > 0 and fee is within expected bounds (< total payment)
    assert!(_price_paid > 0, 1);
    assert!(_fee_paid < 10_000_000, 2);
    assert!(_price_paid + _fee_paid <= 10_000_000, 3);

    ts::end(scenario);
}

#[test]
fun test_probability_updates_in_basis_points() {
    let mut scenario = ts::begin(ADMIN);

    // Setup treasury
    ts::next_tx(&mut scenario, ADMIN);
    {
        let treasury = lmsr_simple::create_treasury_for_testing(ts::ctx(&mut scenario));
        lmsr_simple::share_treasury_for_testing(treasury);
    };

    // Create market with liquidity param in mist (0.01 SUI)
    ts::next_tx(&mut scenario, ADMIN);
    {
        let statement = string::utf8(b"Probability update regression");
        let walrus_cid = string::utf8(b"cid");
        let liquidity_param = 10_000_000; // 0.01 SUI expressed in mist
        let initial_funding = coin::mint_for_testing<SUI>(10_000_000, ts::ctx(&mut scenario));
        let close_time = 1000000;
        let resolve_time = 2000000;

        lmsr_simple::create_market(
            statement,
            close_time,
            resolve_time,
            walrus_cid,
            liquidity_param,
            initial_funding,
            ts::ctx(&mut scenario),
        );
    };

    // Execute YES purchase
    ts::next_tx(&mut scenario, USER);
    {
        let mut market = ts::take_shared<SimpleLMSRMarket>(&scenario);
        let mut treasury = ts::take_shared<ProtocolTreasury>(&scenario);
        let payment = coin::mint_for_testing<SUI>(10_000_000, ts::ctx(&mut scenario));

        lmsr_simple::buy_yes(
            &mut market,
            &mut treasury,
            10_000_000, // 0.01 SUI in mist
            payment,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(market);
        ts::return_shared(treasury);
    };

    // Verify probability moved above 50%
    ts::next_tx(&mut scenario, ADMIN);
    {
        let market = ts::take_shared<SimpleLMSRMarket>(&scenario);
        let probability = lmsr_simple::get_probability_yes(&market);
        assert!(probability > 5000, probability);
        ts::return_shared(market);
    };

    ts::end(scenario);
}
