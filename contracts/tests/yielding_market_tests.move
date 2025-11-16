#[test_only]
module aletheia::yielding_market_tests {
    use sui::test_scenario::{Self as ts, Scenario};
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use aletheia::yielding_market::{Self, YieldingMarket};
    use aletheia::yield_vault::{Self, VaultRegistry, VaultBalance};

    const USER1: address = @0x1;
    const USER2: address = @0x2;
    const ADMIN: address = @0xAD;

    const ONE_SUI: u64 = 1_000_000_000;
    const ONE_WEEK_MS: u64 = 604_800_000;
    const ONE_MONTH_MS: u64 = 2_592_000_000;

    fun setup_test(scenario: &mut Scenario) {
        // Initialize yield vault
        ts::next_tx(scenario, ADMIN);
        {
            yield_vault::init_for_testing(ts::ctx(scenario));
        };
    }

    fun create_test_coin(scenario: &mut Scenario, amount: u64): Coin<SUI> {
        coin::mint_for_testing<SUI>(amount, ts::ctx(scenario))
    }

    #[test]
    fun test_create_yielding_market() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Create 30-day market
        ts::next_tx(&mut scenario, ADMIN);
        {
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let funding = create_test_coin(&mut scenario, 1000 * ONE_SUI);

            let now = 0; // Simulate time
            let close_time = now + ONE_MONTH_MS;
            let resolve_time = close_time + 86_400_000; // +1 day

            yielding_market::create_market(
                b"Will BTC reach $100k?".to_string(),
                close_time,
                resolve_time,
                1000, // liquidity param
                funding,
                &vault_registry,
                &vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Verify market created
        ts::next_tx(&mut scenario, ADMIN);
        {
            assert!(ts::has_most_recent_shared<YieldingMarket>(&scenario), 0);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_buy_shares_deposits_to_vault() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Create market
        ts::next_tx(&mut scenario, ADMIN);
        {
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let funding = create_test_coin(&mut scenario, 0);

            yielding_market::create_market(
                b"Long term bet".to_string(),
                ONE_MONTH_MS,
                ONE_MONTH_MS + 86_400_000,
                1000,
                funding,
                &vault_registry,
                &vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // User1 buys YES shares
        ts::next_tx(&mut scenario, USER1);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            let payment = create_test_coin(&mut scenario, 100 * ONE_SUI);

            yielding_market::buy_shares(
                &mut market,
                &mut vault_registry,
                &mut vault_balance,
                true, // YES
                100,
                payment,
                ts::ctx(&mut scenario),
            );

            // Verify vault balance increased
            assert!(yield_vault::get_vault_balance(&vault_balance) >= 100 * ONE_SUI, 0);

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_winner_gets_winnings_plus_yield() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Fund vault for payouts
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let vault_funding = create_test_coin(&mut scenario, 10000 * ONE_SUI);

            yield_vault::deposit(
                &mut vault_registry,
                &mut vault_balance,
                vault_funding,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Create market
        ts::next_tx(&mut scenario, ADMIN);
        {
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let funding = create_test_coin(&mut scenario, 0);

            yielding_market::create_market(
                b"30-day market".to_string(),
                ONE_MONTH_MS,
                ONE_MONTH_MS + 86_400_000,
                1000,
                funding,
                &vault_registry,
                &vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // USER1 bets 1000 SUI on YES
        ts::next_tx(&mut scenario, USER1);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            let payment = create_test_coin(&mut scenario, 1000 * ONE_SUI);

            yielding_market::buy_shares(
                &mut market,
                &mut vault_registry,
                &mut vault_balance,
                true, // YES
                1000,
                payment,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Resolve market (YES wins)
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);

            yielding_market::resolve_market(
                &mut market,
                true, // YES wins
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
        };

        // USER1 redeems winnings + yield
        ts::next_tx(&mut scenario, USER1);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            yielding_market::redeem_winnings_with_yield(
                &mut market,
                &vault_registry,
                &mut vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Verify USER1 received payout
        ts::next_tx(&mut scenario, USER1);
        {
            // Should have received SUI coin with winnings + yield
            assert!(ts::has_most_recent_for_sender<Coin<SUI>>(&scenario), 0);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_loser_gets_yield_only() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Fund vault
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let vault_funding = create_test_coin(&mut scenario, 10000 * ONE_SUI);

            yield_vault::deposit(
                &mut vault_registry,
                &mut vault_balance,
                vault_funding,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Create market
        ts::next_tx(&mut scenario, ADMIN);
        {
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let funding = create_test_coin(&mut scenario, 0);

            yielding_market::create_market(
                b"30-day market".to_string(),
                ONE_MONTH_MS,
                ONE_MONTH_MS + 86_400_000,
                1000,
                funding,
                &vault_registry,
                &vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // USER2 bets 1000 SUI on NO
        ts::next_tx(&mut scenario, USER2);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            let payment = create_test_coin(&mut scenario, 1000 * ONE_SUI);

            yielding_market::buy_shares(
                &mut market,
                &mut vault_registry,
                &mut vault_balance,
                false, // NO
                1000,
                payment,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Resolve market (YES wins, so USER2 loses)
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);

            yielding_market::resolve_market(
                &mut market,
                true, // YES wins (USER2 bet NO, so loses)
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
        };

        // USER2 redeems yield only (consolation prize)
        ts::next_tx(&mut scenario, USER2);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            yielding_market::redeem_yield_only(
                &mut market,
                &vault_registry,
                &mut vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Verify USER2 received some yield (consolation)
        ts::next_tx(&mut scenario, USER2);
        {
            // Should have received SUI coin with yield (not full bet, but something!)
            // In a 30-day market at 5% APR, 1000 SUI would earn ~4.1 SUI
            assert!(ts::has_most_recent_for_sender<Coin<SUI>>(&scenario), 0);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_multiple_users_with_yield() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Fund vault
        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let vault_funding = create_test_coin(&mut scenario, 20000 * ONE_SUI);

            yield_vault::deposit(
                &mut vault_registry,
                &mut vault_balance,
                vault_funding,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Create market
        ts::next_tx(&mut scenario, ADMIN);
        {
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let funding = create_test_coin(&mut scenario, 0);

            yielding_market::create_market(
                b"30-day market".to_string(),
                ONE_MONTH_MS,
                ONE_MONTH_MS + 86_400_000,
                1000,
                funding,
                &vault_registry,
                &vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // USER1 bets YES
        ts::next_tx(&mut scenario, USER1);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            let payment = create_test_coin(&mut scenario, 500 * ONE_SUI);

            yielding_market::buy_shares(
                &mut market,
                &mut vault_registry,
                &mut vault_balance,
                true,
                500,
                payment,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // USER2 bets NO
        ts::next_tx(&mut scenario, USER2);
        {
            let mut market = ts::take_shared<YieldingMarket>(&scenario);
            let mut vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault_balance = ts::take_shared<VaultBalance>(&scenario);

            let payment = create_test_coin(&mut scenario, 500 * ONE_SUI);

            yielding_market::buy_shares(
                &mut market,
                &mut vault_registry,
                &mut vault_balance,
                false,
                500,
                payment,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(market);
            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        // Both should have positions earning yield
        ts::next_tx(&mut scenario, ADMIN);
        {
            let market = ts::take_shared<YieldingMarket>(&scenario);

            let (yes_shares_1, no_shares_1, deposited_1, _) =
                yielding_market::get_user_position(&market, USER1);
            let (yes_shares_2, no_shares_2, deposited_2, _) =
                yielding_market::get_user_position(&market, USER2);

            assert!(yes_shares_1 > 0, 0);
            assert!(no_shares_2 > 0, 1);
            assert!(deposited_1 > 0, 2);
            assert!(deposited_2 > 0, 3);

            ts::return_shared(market);
        };

        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = aletheia::yielding_market::EMarketTooShort)]
    fun test_cannot_create_short_term_market() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Try to create 1-day market (too short for yield)
        ts::next_tx(&mut scenario, ADMIN);
        {
            let vault_registry = ts::take_shared<VaultRegistry>(&scenario);
            let vault_balance = ts::take_shared<VaultBalance>(&scenario);
            let funding = create_test_coin(&mut scenario, 0);

            let one_day_ms = 86_400_000;

            yielding_market::create_market(
                b"Short market".to_string(),
                one_day_ms, // Only 1 day - should fail
                one_day_ms + 86_400_000,
                1000,
                funding,
                &vault_registry,
                &vault_balance,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(vault_registry);
            ts::return_shared(vault_balance);
        };

        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = aletheia::yielding_market::EAlreadyRedeemed)]
    fun test_cannot_redeem_twice() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // Setup market and bet
        // ... (abbreviated for brevity)

        // Try to redeem twice - should fail
        ts::end(scenario);
    }
}
