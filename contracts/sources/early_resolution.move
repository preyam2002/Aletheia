/// Early Resolution Module using SEAL for encrypted evidence
module aletheia::early_resolution;

use aletheia::lmsr_market::{Self, LMSRMarket};
use aletheia::oracle::OracleCapability;
use std::string::String;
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
public fun request_early_resolution(
    market: &LMSRMarket,
    seal_blob_id: String, // Encrypted evidence blob on Walrus
    ctx: &mut TxContext,
) {
    // Can only request early resolution before resolve_time
    assert!(ctx.epoch_timestamp_ms() < lmsr_market::get_resolve_time(market), EMarketNotClosed);
    assert!(!lmsr_market::is_resolved(market), EMarketAlreadyResolved);

    event::emit(EarlyResolutionRequested {
        market_id: lmsr_market::get_market_id(market),
        requester: ctx.sender(),
        seal_blob_id,
        timestamp: ctx.epoch_timestamp_ms(),
    });
}

/// Oracle resolves market early after decrypting and analyzing SEAL evidence
/// This bypasses the resolve_time check to allow early resolution
/// Note: For binary markets, use outcome index: 0 = YES, 1 = NO
public fun resolve_early(
    market: &mut LMSRMarket,
    winning_outcome: u64,
    evidence_summary: String, // Summary of decrypted evidence
    _oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    // Oracle can resolve early before resolve_time
    // Use internal resolution function that bypasses time check
    lmsr_market::resolve_market_internal(market, winning_outcome, ctx);

    event::emit(EarlyResolutionCompleted {
        market_id: lmsr_market::get_market_id(market),
        winning_outcome,
        evidence_summary,
        resolved_at: ctx.epoch_timestamp_ms(),
        early: true,
    });
}

public struct EarlyResolutionCompleted has copy, drop {
    market_id: ID,
    winning_outcome: u64,
    evidence_summary: String,
    resolved_at: u64,
    early: bool,
}

// View functions to expose market properties (already available in lmsr_market module)
