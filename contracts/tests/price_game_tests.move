/// Tests for price_game module
/// Covers game creation, resolution, claiming, and security scenarios
#[test_only]
module aletheia::price_game_tests;

use sui::test_scenario::{Self as ts, Scenario};
use sui::coin::{Self, Coin};
use sui::sui::SUI;
use aletheia::price_game::{
    Self,
    GameAdminCap,
    GameTreasury,
    GameStats,
    GameSession,
};
use std::string;

// Test addresses
const ADMIN: address = @0xAD;
const PLAYER1: address = @0xA1;
const PLAYER2: address = @0xA2;

// Helper: Start test scenario
fun start_test(): Scenario {
    ts::begin(ADMIN)
}

// Helper: Fund treasury with SUI
fun fund_treasury_helper(scenario: &mut Scenario, amount: u64) {
    ts::next_tx(scenario, ADMIN);
    {
        let treasury = ts::take_shared<GameTreasury>(scenario);
        let admin_cap = ts::take_from_sender<GameAdminCap>(scenario);
        let ctx = ts::ctx(scenario);

        let funding = coin::mint_for_testing<SUI>(amount, ctx);
        price_game::fund_treasury(&mut treasury, funding, &admin_cap, ctx);

        ts::return_shared(treasury);
        ts::return_to_sender(scenario, admin_cap);
    };
}

#[test]
fun test_init() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    // Check that treasury and stats are created
    ts::next_tx(&mut scenario, ADMIN);
    {
        let treasury = ts::take_shared<GameTreasury>(&scenario);
        let stats = ts::take_shared<GameStats>(&scenario);

        assert!(price_game::get_treasury_balance(&treasury) == 0, 0);

        let (total, wins, losses) = price_game::get_stats(&stats);
        assert!(total == 0, 1);
        assert!(wins == 0, 2);
        assert!(losses == 0, 3);

        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    ts::end(scenario);
}

#[test]
fun test_fund_treasury() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    // Fund treasury with 100 SUI
    fund_treasury_helper(&mut scenario, 100_000_000_000);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let treasury = ts::take_shared<GameTreasury>(&scenario);
        assert!(price_game::get_treasury_balance(&treasury) == 100_000_000_000, 0);
        ts::return_shared(treasury);
    };

    ts::end(scenario);
}

#[test]
fun test_start_game() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    // Player starts a game
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(100_000_000, ctx); // 0.1 SUI
        let session = price_game::start_game(
            &mut treasury,
            &mut stats,
            string::utf8(b"SUI"),
            true, // UP
            350, // $3.50
            bet,
            ctx
        );

        let (player, asset, prediction, bet_amount, start_price, _start_time, is_finished, is_claimed) =
            price_game::get_session_info(&session);

        assert!(player == PLAYER1, 0);
        assert!(asset == string::utf8(b"SUI"), 1);
        assert!(prediction == true, 2);
        assert!(bet_amount == 100_000_000, 3);
        assert!(start_price == 350, 4);
        assert!(is_finished == false, 5);
        assert!(is_claimed == false, 6);

        // Stats should be updated
        let (total, _wins, _losses) = price_game::get_stats(&stats);
        assert!(total == 1, 7);

        // Treasury should have collected the bet
        assert!(price_game::get_treasury_balance(&treasury) == 100_100_000_000, 8);

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = price_game::EInsufficientBet)]
fun test_start_game_insufficient_bet() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    // Try to bet less than minimum (0.1 SUI)
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(50_000_000, ctx); // 0.05 SUI - too low!
        let session = price_game::start_game(
            &mut treasury,
            &mut stats,
            string::utf8(b"SUI"),
            true,
            350,
            bet,
            ctx
        );

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    ts::end(scenario);
}

#[test]
fun test_resolve_game_win() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    // Start game
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(100_000_000, ctx);
        let session = price_game::start_game(
            &mut treasury,
            &mut stats,
            string::utf8(b"SUI"),
            true, // Predicting UP
            350, // $3.50 start
            bet,
            ctx
        );

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    // Wait 30+ seconds, then resolve (price went UP)
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut session = ts::take_from_address<GameSession>(&scenario, PLAYER1);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let admin_cap = ts::take_from_sender<GameAdminCap>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        price_game::resolve_game(
            &mut session,
            &mut treasury,
            &mut stats,
            370, // $3.70 - price went UP
            &admin_cap,
            ctx
        );

        let (is_finished, won) = price_game::get_result(&session);
        assert!(is_finished == true, 0);
        assert!(option::is_some(&won), 1);
        assert!(*option::borrow(&won) == true, 2); // Player won!

        // Stats should show 1 win
        let (_total, wins, _losses) = price_game::get_stats(&stats);
        assert!(wins == 1, 3);

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
        ts::return_to_sender(&scenario, admin_cap);
    };

    ts::end(scenario);
}

#[test]
fun test_resolve_game_loss() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    // Start game
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(100_000_000, ctx);
        let session = price_game::start_game(
            &mut treasury,
            &mut stats,
            string::utf8(b"SUI"),
            true, // Predicting UP
            350,
            bet,
            ctx
        );

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    // Resolve with price going DOWN
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut session = ts::take_from_address<GameSession>(&scenario, PLAYER1);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let admin_cap = ts::take_from_sender<GameAdminCap>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        price_game::resolve_game(
            &mut session,
            &mut treasury,
            &mut stats,
            330, // $3.30 - price went DOWN
            &admin_cap,
            ctx
        );

        let (is_finished, won) = price_game::get_result(&session);
        assert!(is_finished == true, 0);
        assert!(*option::borrow(&won) == false, 1); // Player lost

        // Stats should show 1 loss
        let (_total, _wins, losses) = price_game::get_stats(&stats);
        assert!(losses == 1, 2);

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
        ts::return_to_sender(&scenario, admin_cap);
    };

    ts::end(scenario);
}

#[test]
fun test_claim_winnings() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    let initial_balance = 100_000_000_000;

    // Start and win game
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(100_000_000, ctx);
        let session = price_game::start_game(
            &mut treasury,
            &mut stats,
            string::utf8(b"SUI"),
            true,
            350,
            bet,
            ctx
        );

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    // Resolve as winner
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut session = ts::take_from_address<GameSession>(&scenario, PLAYER1);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let admin_cap = ts::take_from_sender<GameAdminCap>(&scenario);

        price_game::resolve_game(
            &mut session,
            &mut treasury,
            &mut stats,
            370,
            &admin_cap,
            ts::ctx(&mut scenario)
        );

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
        ts::return_to_sender(&scenario, admin_cap);
    };

    // Claim winnings
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut session = ts::take_from_sender<GameSession>(&scenario);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);

        price_game::claim_winnings(
            &mut session,
            &mut treasury,
            ts::ctx(&mut scenario)
        );

        assert!(price_game::has_claimed(&session) == true, 0);

        // Treasury should have paid out 1.95x bet (195 MIST)
        let expected_payout = (100_000_000 * 195) / 100; // 195 million MIST
        let expected_balance = initial_balance + 100_000_000 - expected_payout;
        assert!(price_game::get_treasury_balance(&treasury) == expected_balance, 1);

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
    };

    // Verify player received payout
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let payout = ts::take_from_sender<Coin<SUI>>(&scenario);
        assert!(coin::value(&payout) == 195_000_000, 0); // 0.195 SUI (1.95x 0.1 SUI)
        ts::return_to_sender(&scenario, payout);
    };

    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = price_game::EAlreadyClaimed)]
fun test_double_claim() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    // Start, resolve, and claim once
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(100_000_000, ctx);
        let session = price_game::start_game(&mut treasury, &mut stats, string::utf8(b"SUI"), true, 350, bet, ctx);

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut session = ts::take_from_address<GameSession>(&scenario, PLAYER1);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let admin_cap = ts::take_from_sender<GameAdminCap>(&scenario);

        price_game::resolve_game(&mut session, &mut treasury, &mut stats, 370, &admin_cap, ts::ctx(&mut scenario));

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
        ts::return_to_sender(&scenario, admin_cap);
    };

    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut session = ts::take_from_sender<GameSession>(&scenario);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);

        price_game::claim_winnings(&mut session, &mut treasury, ts::ctx(&mut scenario));

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
    };

    // Try to claim again - should fail
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut session = ts::take_from_sender<GameSession>(&scenario);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);

        price_game::claim_winnings(&mut session, &mut treasury, ts::ctx(&mut scenario));

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
    };

    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = price_game::EUnauthorized)]
fun test_unauthorized_claim() {
    let mut scenario = start_test();

    ts::next_tx(&mut scenario, ADMIN);
    {
        price_game::init_for_testing(ts::ctx(&mut scenario));
    };

    fund_treasury_helper(&mut scenario, 100_000_000_000);

    // PLAYER1 starts game
    ts::next_tx(&mut scenario, PLAYER1);
    {
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let ctx = ts::ctx(&mut scenario);

        let bet = coin::mint_for_testing<SUI>(100_000_000, ctx);
        let session = price_game::start_game(&mut treasury, &mut stats, string::utf8(b"SUI"), true, 350, bet, ctx);

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
    };

    // Resolve
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut session = ts::take_from_address<GameSession>(&scenario, PLAYER1);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);
        let mut stats = ts::take_shared<GameStats>(&scenario);
        let admin_cap = ts::take_from_sender<GameAdminCap>(&scenario);

        price_game::resolve_game(&mut session, &mut treasury, &mut stats, 370, &admin_cap, ts::ctx(&mut scenario));

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
        ts::return_shared(stats);
        ts::return_to_sender(&scenario, admin_cap);
    };

    // PLAYER2 tries to claim PLAYER1's winnings - should fail
    ts::next_tx(&mut scenario, PLAYER2);
    {
        let mut session = ts::take_from_address<GameSession>(&scenario, PLAYER1);
        let mut treasury = ts::take_shared<GameTreasury>(&scenario);

        price_game::claim_winnings(&mut session, &mut treasury, ts::ctx(&mut scenario));

        transfer::public_transfer(session, PLAYER1);
        ts::return_shared(treasury);
    };

    ts::end(scenario);
}
