/// Oracle Reputation & Trust Scoring Module
/// Tracks oracle accuracy, confidence calibration, and performance metrics
/// Enables multi-oracle systems with reputation-based weighting
module aletheia::oracle_reputation;

use sui::table::{Self, Table};
use sui::event;
use sui::object;

// Error codes
const EUnauthorized: u64 = 1;
const EInvalidConfidence: u64 = 2;

/// Oracle reputation data
public struct OracleReputation has key, store {
    id: UID,
    oracle_address: address,
    total_resolutions: u64,
    correct_resolutions: u64,
    incorrect_resolutions: u64,
    total_confidence_score: u64, // Sum of all confidence scores (0-100)
    calibration_score: u64,      // Confidence vs accuracy alignment (0-100)
    average_response_time_ms: u64,
    total_response_time_ms: u64,
    stake_amount: u64,           // SUI staked by oracle
    slashed_amount: u64,         // Amount slashed for incorrect predictions
    reputation_score: u64,       // Overall score (0-100)
    created_at: u64,
    last_updated: u64,
}

/// Global oracle registry
public struct OracleRegistry has key {
    id: UID,
    oracles: Table<address, ID>, // address -> OracleReputation ID
    total_oracles: u64,
}

// Events
public struct OracleRegistered has copy, drop {
    oracle_address: address,
    reputation_id: ID,
    timestamp: u64,
}

public struct ResolutionRecorded has copy, drop {
    oracle_address: address,
    market_id: ID,
    was_correct: bool,
    confidence: u64,
    response_time_ms: u64,
    new_reputation_score: u64,
}

/// Emitted whenever oracle reputation is updated with full state
public struct OracleReputationUpdated has copy, drop {
    oracle_address: address,
    reputation_id: ID,
    total_resolutions: u64,
    correct_resolutions: u64,
    incorrect_resolutions: u64,
    calibration_score: u64,
    average_response_time_ms: u64,
    stake_amount: u64,
    slashed_amount: u64,
    reputation_score: u64,
    last_updated: u64,
}
/// Initialize the oracle registry (called once at deployment)
fun init(ctx: &mut TxContext) {
    let registry = OracleRegistry {
        id: object::new(ctx),
        oracles: table::new(ctx),
        total_oracles: 0,
    };
    transfer::share_object(registry);
}

/// Register a new oracle in the reputation system
public fun register_oracle(
    registry: &mut OracleRegistry,
    ctx: &mut TxContext,
) {
    let oracle_address = ctx.sender();

    // Check if oracle already registered
    assert!(!table::contains(&registry.oracles, oracle_address), EUnauthorized);

    let reputation = OracleReputation {
        id: object::new(ctx),
        oracle_address,
        total_resolutions: 0,
        correct_resolutions: 0,
        incorrect_resolutions: 0,
        total_confidence_score: 0,
        calibration_score: 100, // Start with perfect calibration
        average_response_time_ms: 0,
        total_response_time_ms: 0,
        stake_amount: 0,
        slashed_amount: 0,
        reputation_score: 50, // Start with neutral score
        created_at: ctx.epoch_timestamp_ms(),
        last_updated: ctx.epoch_timestamp_ms(),
    };

    let reputation_id = object::id(&reputation);

    // Add to registry
    table::add(&mut registry.oracles, oracle_address, reputation_id);
    registry.total_oracles = registry.total_oracles + 1;

    // Share the reputation object
    transfer::share_object(reputation);

    event::emit(OracleRegistered {
        oracle_address,
        reputation_id,
        timestamp: ctx.epoch_timestamp_ms(),
    });
}

/// Record a market resolution by an oracle
public fun record_resolution(
    reputation: &mut OracleReputation,
    market_id: ID,
    was_correct: bool,
    confidence: u64, // 0-100
    response_time_ms: u64,
    ctx: &mut TxContext,
) {
    // Validate confidence
    assert!(confidence <= 100, EInvalidConfidence);

    // Update resolution counts
    reputation.total_resolutions = reputation.total_resolutions + 1;
    if (was_correct) {
        reputation.correct_resolutions = reputation.correct_resolutions + 1;
    } else {
        reputation.incorrect_resolutions = reputation.incorrect_resolutions + 1;
    };

    // Update confidence tracking
    reputation.total_confidence_score = reputation.total_confidence_score + confidence;

    // Update response time
    reputation.total_response_time_ms = reputation.total_response_time_ms + response_time_ms;
    reputation.average_response_time_ms = reputation.total_response_time_ms / reputation.total_resolutions;

    // Recalculate calibration score
    let accuracy = (reputation.correct_resolutions * 100) / reputation.total_resolutions;
    let avg_confidence = reputation.total_confidence_score / reputation.total_resolutions;

    // Calibration = 100 - |accuracy - avg_confidence|
    let diff = if (accuracy > avg_confidence) {
        accuracy - avg_confidence
    } else {
        avg_confidence - accuracy
    };
    reputation.calibration_score = if (diff > 100) { 0 } else { 100 - diff };

    // Calculate overall reputation score
    // 50% accuracy, 30% calibration, 10% speed, 10% volume
    let speed_score = if (reputation.average_response_time_ms < 5000) { 100 }
                      else if (reputation.average_response_time_ms < 10000) { 75 }
                      else if (reputation.average_response_time_ms < 30000) { 50 }
                      else { 25 };

    let volume_score = if (reputation.total_resolutions >= 100) { 100 }
                       else if (reputation.total_resolutions >= 50) { 75 }
                       else if (reputation.total_resolutions >= 10) { 50 }
                       else { 25 };

    reputation.reputation_score = (
        (accuracy * 50 / 100) +
        (reputation.calibration_score * 30 / 100) +
        (speed_score * 10 / 100) +
        (volume_score * 10 / 100)
    );

    reputation.last_updated = ctx.epoch_timestamp_ms();

    let reputation_id = object::id(reputation);

    event::emit(ResolutionRecorded {
        oracle_address: reputation.oracle_address,
        market_id,
        was_correct,
        confidence,
        response_time_ms,
        new_reputation_score: reputation.reputation_score,
    });

    // Emit comprehensive reputation update event with full state
    event::emit(OracleReputationUpdated {
        oracle_address: reputation.oracle_address,
        reputation_id,
        total_resolutions: reputation.total_resolutions,
        correct_resolutions: reputation.correct_resolutions,
        incorrect_resolutions: reputation.incorrect_resolutions,
        calibration_score: reputation.calibration_score,
        average_response_time_ms: reputation.average_response_time_ms,
        stake_amount: reputation.stake_amount,
        slashed_amount: reputation.slashed_amount,
        reputation_score: reputation.reputation_score,
        last_updated: reputation.last_updated,
    });
}

/// Get oracle reputation score
public fun get_reputation_score(reputation: &OracleReputation): u64 {
    reputation.reputation_score
}

/// Get oracle accuracy percentage
public fun get_accuracy(reputation: &OracleReputation): u64 {
    if (reputation.total_resolutions == 0) {
        return 0
    };
    (reputation.correct_resolutions * 100) / reputation.total_resolutions
}

/// Get oracle calibration score
public fun get_calibration_score(reputation: &OracleReputation): u64 {
    reputation.calibration_score
}

/// Get total resolutions
public fun get_total_resolutions(reputation: &OracleReputation): u64 {
    reputation.total_resolutions
}

/// Get average response time
public fun get_average_response_time(reputation: &OracleReputation): u64 {
    reputation.average_response_time_ms
}

/// Get oracle address
public fun get_oracle_address(reputation: &OracleReputation): address {
    reputation.oracle_address
}

// Test helper
#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
