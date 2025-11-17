/// Price Prediction Market Module
/// Creates markets predicting crypto prices (BTC, ETH, SUI, SOL) at future times
/// Uses multi-outcome LMSR with price ranges as outcomes
module aletheia::price_prediction;

use sui::coin::Coin;
use sui::sui::SUI;
use std::string::{Self, String};
use aletheia::multi_outcome_lmsr::{Self, AdminCap};

// Error codes
const EInvalidAsset: u64 = 1;
const EInvalidTimeframe: u64 = 2;
const EInvalidPriceRanges: u64 = 3;

/// Supported crypto assets
const ASSET_BTC: vector<u8> = b"BTC";
const ASSET_ETH: vector<u8> = b"ETH";
const ASSET_SUI: vector<u8> = b"SUI";
const ASSET_SOL: vector<u8> = b"SOL";

/// Supported timeframes (in milliseconds)
const TIMEFRAME_1H: u64 = 3_600_000;
const TIMEFRAME_12H: u64 = 43_200_000;
const TIMEFRAME_24H: u64 = 86_400_000;
const TIMEFRAME_1W: u64 = 604_800_000;
const TIMEFRAME_1M: u64 = 2_592_000_000;

/// Price prediction market created event
#[allow(unused_field)]
public struct PricePredictionMarketCreated has copy, drop {
    market_id: ID,
    asset: String,
    timeframe_ms: u64,
    prediction_time: u64,
    price_ranges: vector<String>,
    current_price: u64, // Current price when market was created
}

/// Create a price prediction market
/// Example: "BTC price in 24H" with ranges: ["<$95k", "$95k-$100k", "$100k-$105k", ">$105k"]
public fun create_price_prediction_market(
    asset: String, // "BTC", "ETH", "SUI", "SOL"
    timeframe_ms: u64, // Time from now to prediction (e.g., 86400000 for 24H)
    price_ranges: vector<String>, // Price ranges as outcome options
    current_price: u64, // Current price in USD cents (e.g., 9500000 = $95,000.00)
    liquidity_param: u64,
    initial_funding: Coin<SUI>,
    admin_cap: &AdminCap,
    ctx: &mut TxContext,
) {
    // Validate asset
    let asset_bytes = string::as_bytes(&asset);
    let asset_btc = ASSET_BTC;
    let asset_eth = ASSET_ETH;
    let asset_sui = ASSET_SUI;
    let asset_sol = ASSET_SOL;
    assert!(
        asset_bytes == &asset_btc ||
        asset_bytes == &asset_eth ||
        asset_bytes == &asset_sui ||
        asset_bytes == &asset_sol,
        EInvalidAsset
    );

    // Validate timeframe
    assert!(
        timeframe_ms == TIMEFRAME_1H ||
        timeframe_ms == TIMEFRAME_12H ||
        timeframe_ms == TIMEFRAME_24H ||
        timeframe_ms == TIMEFRAME_1W ||
        timeframe_ms == TIMEFRAME_1M,
        EInvalidTimeframe
    );

    // Validate price ranges (should have at least 2 ranges)
    assert!(price_ranges.length() >= 2, EInvalidPriceRanges);

    // Calculate timestamps
    let now = ctx.epoch_timestamp_ms();
    let prediction_time = now + timeframe_ms;
    let close_time = prediction_time - 3_600_000; // Close 1 hour before prediction time
    let resolve_time = prediction_time; // Resolve at prediction time

    // Build market statement
    let timeframe_str = get_timeframe_string(timeframe_ms);
    let mut statement = string::utf8(b"Price of ");
    string::append(&mut statement, asset);
    string::append(&mut statement, string::utf8(b" in "));
    string::append(&mut statement, timeframe_str);

    // Evidence blob (contains current price and asset info)
    let mut evidence = string::utf8(b"{\"asset\":\"");
    string::append(&mut evidence, asset);
    string::append(&mut evidence, string::utf8(b"\",\"current_price\":"));
    string::append(&mut evidence, u64_to_string(current_price));
    string::append(&mut evidence, string::utf8(b",\"timeframe_ms\":"));
    string::append(&mut evidence, u64_to_string(timeframe_ms));
    string::append(&mut evidence, string::utf8(b"}"));

    // Create multi-outcome market
    multi_outcome_lmsr::create_market(
        statement,
        price_ranges,
        close_time,
        resolve_time,
        evidence,
        liquidity_param,
        string::utf8(b"price_prediction"),
        initial_funding,
        admin_cap,
        ctx,
    );

    // Note: We can't get the market ID here directly since create_market shares it
    // The event will be emitted by multi_outcome_lmsr module
}

/// Helper: Convert timeframe to readable string
fun get_timeframe_string(timeframe_ms: u64): String {
    if (timeframe_ms == TIMEFRAME_1H) {
        string::utf8(b"1 hour")
    } else if (timeframe_ms == TIMEFRAME_12H) {
        string::utf8(b"12 hours")
    } else if (timeframe_ms == TIMEFRAME_24H) {
        string::utf8(b"24 hours")
    } else if (timeframe_ms == TIMEFRAME_1W) {
        string::utf8(b"1 week")
    } else if (timeframe_ms == TIMEFRAME_1M) {
        string::utf8(b"1 month")
    } else {
        string::utf8(b"custom")
    }
}

/// Helper: Convert u64 to string
fun u64_to_string(value: u64): String {
    if (value == 0) {
        return string::utf8(b"0")
    };

    let mut digits = vector::empty<u8>();
    let mut n = value;

    while (n > 0) {
        let digit = ((n % 10) as u8) + 48; // 48 is ASCII '0'
        vector::push_back(&mut digits, digit);
        n = n / 10;
    };

    vector::reverse(&mut digits);
    string::utf8(digits)
}

/// Get supported assets
public fun get_supported_assets(): vector<String> {
    vector[
        string::utf8(ASSET_BTC),
        string::utf8(ASSET_ETH),
        string::utf8(ASSET_SUI),
        string::utf8(ASSET_SOL),
    ]
}

/// Get supported timeframes (in ms)
public fun get_supported_timeframes(): vector<u64> {
    vector[
        TIMEFRAME_1H,
        TIMEFRAME_12H,
        TIMEFRAME_24H,
        TIMEFRAME_1W,
        TIMEFRAME_1M,
    ]
}

/// Generate suggested price ranges based on current price
/// Returns vector of strings like ["<$95k", "$95k-$100k", "$100k-$105k", ">$105k"]
public fun generate_price_ranges(
    current_price_cents: u64, // Price in cents (e.g., 9500000 = $95,000)
    range_count: u64, // Number of ranges to generate (typically 3-5)
    range_width_cents: u64, // Width of each range in cents
): vector<String> {
    let mut ranges = vector::empty<String>();
    let start_price = current_price_cents - (range_width_cents / 2);

    // First range: < start_price
    let mut first_range = string::utf8(b"< $");
    string::append(&mut first_range, format_price(start_price));
    vector::push_back(&mut ranges, first_range);

    // Middle ranges
    let mut i = 0;
    while (i < range_count - 2) {
        let lower = start_price + (i * range_width_cents);
        let upper = lower + range_width_cents;

        let mut range = string::utf8(b"$");
        string::append(&mut range, format_price(lower));
        string::append(&mut range, string::utf8(b" - $"));
        string::append(&mut range, format_price(upper));
        vector::push_back(&mut ranges, range);

        i = i + 1;
    };

    // Last range: > end_price
    let end_price = start_price + ((range_count - 2) * range_width_cents);
    let mut last_range = string::utf8(b"> $");
    string::append(&mut last_range, format_price(end_price));
    vector::push_back(&mut ranges, last_range);

    ranges
}

/// Format price in cents to readable string (e.g., 9500000 -> "95,000")
fun format_price(price_cents: u64): String {
    let dollars = price_cents / 100;
    u64_to_string(dollars)
}

#[test_only]
public fun test_generate_ranges(): vector<String> {
    // Test generating ranges for BTC at $95,000
    let current_price = 9500000; // $95,000 in cents
    let range_count = 4;
    let range_width = 500000; // $5,000
    generate_price_ranges(current_price, range_count, range_width)
}
