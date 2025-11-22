/// Early Resolution Module using SEAL for encrypted evidence
module aletheia::early_resolution;

use aletheia::lmsr_market::{Self, LMSRMarket};
use aletheia::oracle::{Self, OracleCapability};
use std::string::String;
use sui::clock::{Self, Clock};
use sui::event;

// Error codes
const EMarketNotClosed: u64 = 1;
const EMarketAlreadyResolved: u64 = 2;

/// Event for early resolution request with encrypted evidence
public struct EarlyResolutionRequested has copy, drop {
    market_id: ID,
    requester: address,
    seal_blob_id: String, // SEAL encrypted blob ID
    timestamp: u64,
}

/// Request early resolution with encrypted evidence (SEAL)
/// Anyone can submit encrypted evidence before resolve_time
/// Oracle will decrypt and analyze to determine if market can be resolved early
entry fun request_early_resolution(
    market: &LMSRMarket,
    clock: &Clock,
    seal_blob_id: String, // Encrypted evidence blob on Walrus
    ctx: &TxContext,
) {
    // Can only request early resolution before resolve_time
    assert!(clock::timestamp_ms(clock) < lmsr_market::get_resolve_time(market), EMarketNotClosed);
    assert!(!lmsr_market::is_resolved(market), EMarketAlreadyResolved);

    event::emit(EarlyResolutionRequested {
        market_id: lmsr_market::get_market_id(market),
        requester: ctx.sender(),
        seal_blob_id,
        timestamp: clock::timestamp_ms(clock),
    });
}

/// Oracle resolves market early after decrypting and analyzing SEAL evidence
/// This bypasses the resolve_time check to allow early resolution
/// Note: For binary markets, use outcome index: 0 = YES, 1 = NO
entry fun resolve_early(
    market: &mut LMSRMarket,
    clock: &Clock,
    winning_outcome: u64,
    evidence_summary: String, // Summary of decrypted evidence
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    // Verify caller has oracle capability
    oracle::assert_is_oracle(oracle_cap, ctx);
    // Oracle can resolve early before resolve_time
    // Use internal resolution function that bypasses time check
    lmsr_market::resolve_market_internal(market, winning_outcome, ctx);

    // For binary markets: outcome 0 = YES (true), outcome 1 = NO (false)
    // Note: We can't access outcome_count directly, so we'll determine binary from context
    // The outcome boolean is only meaningful for binary markets
    let outcome = winning_outcome == 0; // For binary: 0 = YES = true

    event::emit(EarlyResolutionCompleted {
        market_id: lmsr_market::get_market_id(market),
        winning_outcome,
        outcome, // Boolean for binary markets (true = YES, false = NO)
        evidence_summary,
        resolved_at: clock::timestamp_ms(clock),
        early: true,
    });
}

public struct EarlyResolutionCompleted has copy, drop {
    market_id: ID,
    winning_outcome: u64, // Outcome index (0-N)
    outcome: bool, // Boolean for binary markets (true = YES/outcome 0, false = NO/outcome 1)
    evidence_summary: String,
    resolved_at: u64,
    early: bool,
}

// View functions to expose market properties (already available in lmsr_market module)

#[test_only]
public fun init_for_testing(_ctx: &mut TxContext) {
    // No initialization needed for early_resolution module
}
