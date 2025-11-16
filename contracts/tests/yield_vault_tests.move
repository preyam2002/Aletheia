#[test_only]
module aletheia::yield_vault_tests {
    use sui::test_scenario::{Self as ts, Scenario};
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use aletheia::yield_vault::{Self, VaultRegistry, VaultBalance, DepositPosition};

    const USER1: address = @0x1;
    const USER2: address = @0x2;
    const ADMIN: address = @0xAD;

    const ONE_SUI: u64 = 1_000_000_000;
    const ONE_YEAR_MS: u64 = 31_536_000_000;

    fun setup_test(scenario: &mut Scenario) {
        ts::next_tx(scenario, ADMIN);
        {
            yield_vault::init_for_testing(ts::ctx(scenario));
        };
    }

    fun create_test_coin(scenario: &mut Scenario, amount: u64): Coin<SUI> {
        coin::mint_for_testing<SUI>(amount, ts::ctx(scenario))
    }

    #[test]
    fun test_deposit() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        // User deposits 100 SUI
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 100 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            // Verify registry updated
            assert!(yield_vault::get_total_deposited(&registry) == 100 * ONE_SUI, 0);
            assert!(yield_vault::get_vault_balance(&vault) == 100 * ONE_SUI, 1);

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Verify user received position
        ts::next_tx(&mut scenario, USER1);
        {
            assert!(ts::has_most_recent_for_sender<DepositPosition>(&scenario), 2);
            let position = ts::take_from_sender<DepositPosition>(&scenario);

            assert!(yield_vault::get_principal(&position) == 100 * ONE_SUI, 3);
            assert!(yield_vault::get_yield_earned(&position) == 0, 4);

            ts::return_to_sender(&scenario, position);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_yield_calculation() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        // Deposit 1000 SUI
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 1000 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Fast forward 1 year and check yield
        ts::next_tx(&mut scenario, USER1);
        {
            let registry = ts::take_shared<VaultRegistry>(&scenario);
            let position = ts::take_from_sender<DepositPosition>(&scenario);

            // APR is 5% (500 basis points)
            // Principal: 1000 SUI
            // Time: 1 year
            // Expected yield: 1000 * 0.05 = 50 SUI

            let current_time = 0 + ONE_YEAR_MS; // Simulate 1 year later
            let (total_value, total_yield) = yield_vault::get_position_value(
                &position,
                &registry,
                current_time,
            );

            // Expected: 1000 + 50 = 1050 SUI
            assert!(total_value == 1050 * ONE_SUI, 0);
            assert!(total_yield == 50 * ONE_SUI, 1);

            ts::return_shared(registry);
            ts::return_to_sender(&scenario, position);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_claim_yield() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        // Deposit
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);

            // Add initial funds to vault for yield payout
            let vault_funding = create_test_coin(&mut scenario, 1000 * ONE_SUI);
            yield_vault::deposit(
                &mut registry,
                &mut vault,
                vault_funding,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Claim yield after some time
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let mut position = ts::take_from_sender<DepositPosition>(&scenario);

            yield_vault::claim_yield(
                &mut registry,
                &mut vault,
                &mut position,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
            ts::return_to_sender(&scenario, position);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_withdraw_full() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        // Deposit
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 100 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Withdraw
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let position = ts::take_from_sender<DepositPosition>(&scenario);

            yield_vault::withdraw(
                &mut registry,
                &mut vault,
                position,
                ts::ctx(&mut scenario),
            );

            // Verify registry updated
            assert!(yield_vault::get_total_deposited(&registry) == 0, 0);

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Verify user received coins
        ts::next_tx(&mut scenario, USER1);
        {
            // User should have received SUI coin back
            assert!(ts::has_most_recent_for_sender<Coin<SUI>>(&scenario), 0);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_withdraw_partial() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        // Deposit 100 SUI
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 100 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Withdraw 40 SUI
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let mut position = ts::take_from_sender<DepositPosition>(&scenario);

            yield_vault::withdraw_partial(
                &mut registry,
                &mut vault,
                &mut position,
                40 * ONE_SUI,
                ts::ctx(&mut scenario),
            );

            // Verify position updated
            assert!(yield_vault::get_principal(&position) == 60 * ONE_SUI, 0);

            ts::return_shared(registry);
            ts::return_shared(vault);
            ts::return_to_sender(&scenario, position);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_multiple_users() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        // USER1 deposits 100 SUI
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 100 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // USER2 deposits 200 SUI
        ts::next_tx(&mut scenario, USER2);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 200 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            // Verify total deposits
            assert!(yield_vault::get_total_deposited(&registry) == 300 * ONE_SUI, 0);

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        ts::end(scenario);
    }

    #[test]
    fun test_update_apr() {
        let mut scenario = ts::begin(ADMIN);
        setup_test(&mut scenario);

        ts::next_tx(&mut scenario, ADMIN);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);

            // Default APR is 5% (500 basis points)
            assert!(yield_vault::get_current_apr(&registry) == 500, 0);

            // Update to 10% (1000 basis points)
            yield_vault::update_apr(
                &mut registry,
                1000,
                ts::ctx(&mut scenario),
            );

            assert!(yield_vault::get_current_apr(&registry) == 1000, 1);

            ts::return_shared(registry);
        };

        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = aletheia::yield_vault::EZeroDeposit)]
    fun test_cannot_deposit_zero() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 0);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        ts::end(scenario);
    }

    #[test]
    #[expected_failure(abort_code = aletheia::yield_vault::EWithdrawTooMuch)]
    fun test_cannot_withdraw_more_than_principal() {
        let mut scenario = ts::begin(USER1);
        setup_test(&mut scenario);

        // Deposit 100 SUI
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let deposit_coin = create_test_coin(&mut scenario, 100 * ONE_SUI);

            yield_vault::deposit(
                &mut registry,
                &mut vault,
                deposit_coin,
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
        };

        // Try to withdraw 150 SUI (more than deposited)
        ts::next_tx(&mut scenario, USER1);
        {
            let mut registry = ts::take_shared<VaultRegistry>(&scenario);
            let mut vault = ts::take_shared<VaultBalance>(&scenario);
            let mut position = ts::take_from_sender<DepositPosition>(&scenario);

            yield_vault::withdraw_partial(
                &mut registry,
                &mut vault,
                &mut position,
                150 * ONE_SUI, // Should fail
                ts::ctx(&mut scenario),
            );

            ts::return_shared(registry);
            ts::return_shared(vault);
            ts::return_to_sender(&scenario, position);
        };

        ts::end(scenario);
    }
}
