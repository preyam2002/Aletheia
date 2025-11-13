/// Fixed-point math library for LMSR implementation
/// Uses 18 decimal places of precision (10^18 = 1.0)
module aletheia::math;

// Constants
const PRECISION: u128 = 1_000_000_000_000_000_000; // 10^18
#[allow(unused_const)]
const E_PRECISION: u128 = 2_718_281_828_000_000_000; // e ≈ 2.718281828 in fixed-point

// Error codes
const EInvalidInput: u64 = 2;
const EDivisionByZero: u64 = 3;

/// Multiply two fixed-point numbers
/// Handles overflow by splitting large multiplications
public fun fp_mul(a: u128, b: u128): u128 {
    // Standard fixed-point multiplication: (a * b) / PRECISION
    // To avoid overflow when both are large, we can split:
    // If max(a, b) > sqrt(max_u128), we need to be careful
    // Simple approach: divide the larger value first to reduce intermediate size
    let max_u128_half = 18446744073709551615u128; // Approx max_u128 / 2

    // If either value is very large, divide first to avoid overflow
    if (a > max_u128_half || b > max_u128_half) {
        // One is very large, divide it first (loses some precision but avoids overflow)
        if (a > b) {
            (a / PRECISION) * b
        } else {
            a * (b / PRECISION)
        }
    } else {
        // Both are reasonable size, safe to multiply
        (a * b) / PRECISION
    }
}

/// Divide two fixed-point numbers
/// Handles overflow by checking if multiplication would overflow
public fun fp_div(a: u128, b: u128): u128 {
    assert!(b > 0, EDivisionByZero);

    // Check if a * PRECISION would overflow
    // max_u128 = 340282366920938463463374607431768211455
    // If a > max_u128 / PRECISION, then a * PRECISION will overflow
    let max_safe = 340282366920938463463u128; // max_u128 / PRECISION

    if (a > max_safe) {
        // To avoid overflow, rearrange: (a * PRECISION) / b = a * (PRECISION / b)
        // But PRECISION / b might lose precision, so we use: (a / b) * PRECISION
        // This loses some precision but avoids overflow
        (a / b) * PRECISION
    } else {
        // Safe to multiply
        (a * PRECISION) / b
    }
}

/// Calculate e^x using Taylor series
/// x should be in fixed-point format (scaled by PRECISION)
/// Accurate for -2 <= x <= 2
public fun exp(x: u128): u128 {
    // For numerical stability, use: e^x = e^(n) × e^(r)
    // where x = n + r, n is integer, |r| < 1

    // Handle special cases
    if (x == 0) {
        return PRECISION // e^0 = 1
    };

    // Taylor series: e^x = 1 + x + x²/2! + x³/3! + x⁴/4! + ...
    // We'll compute first 20 terms for good accuracy

    let mut result = PRECISION; // Start with 1.0
    let mut term = PRECISION; // Current term in series
    let mut i = 1u128;

    // Calculate up to 20 terms
    while (i <= 20) {
        term = fp_mul(term, x) / i;
        result = result + term;

        // Early termination if term becomes negligible
        if (term < 1000) {
            // Less than 10^-15
            break
        };

        i = i + 1;
    };

    result
}

/// Calculate ln(x) using Taylor series
/// x should be in fixed-point format
/// Accurate for 0.5 <= x <= 2.0
public fun ln(x: u128): u128 {
    assert!(x > 0, EInvalidInput);

    // For x close to 1, use: ln(x) = 2 × [(y) + (y³)/3 + (y⁵)/5 + ...]
    // where y = (x-1)/(x+1)

    // Special case: ln(1) = 0
    if (x == PRECISION) {
        return 0
    };

    // For x far from 1, normalize first
    // ln(x) = ln(m × 2^n) = ln(m) + n×ln(2)
    // where 1 <= m < 2

    let mut normalized = x;
    let mut exponent = 0u128;

    // Normalize to range [PRECISION, 2×PRECISION]
    while (normalized < PRECISION / 2) {
        normalized = normalized * 2;
        exponent = exponent + 1;
    };

    while (normalized > 2 * PRECISION) {
        normalized = normalized / 2;
        exponent = exponent + 1;
    };

    // Now compute ln(normalized) using Taylor series
    // ln(x) = (x-1) - (x-1)²/2 + (x-1)³/3 - (x-1)⁴/4 + ...

    let y: u128;
    let mut is_negative: bool;

    if (normalized >= PRECISION) {
        y = normalized - PRECISION;
        is_negative = false;
    } else {
        y = PRECISION - normalized;
        is_negative = true;
    };

    let mut result = 0u128;
    let mut term = y;
    let mut i = 1u128;

    while (i <= 20) {
        if (i % 2 == 1) {
            result = result + (term / i);
        } else {
            if (result > term / i) {
                result = result - (term / i);
            } else {
                result = (term / i) - result;
                is_negative = !is_negative;
            }
        };

        term = fp_mul(term, y);
        i = i + 1;

        if (term < 1000) break;
    };

    // Add back the exponent adjustment: n × ln(2)
    // ln(2) ≈ 0.693147180559945309
    let ln2 = 693147180_559945309u128;

    if (exponent > 0) {
        if (is_negative) {
            if (result > exponent * ln2) {
                result = result - exponent * ln2;
            } else {
                result = exponent * ln2 - result;
                is_negative = false;
            }
        } else {
            result = result + exponent * ln2;
        }
    };

    if (is_negative) {
        // Return 0 for negative results (shouldn't happen in valid range)
        0
    } else {
        result
    }
}

/// Calculate ln(a + b) for efficiency
/// Used in LMSR: ln(e^x + e^y)
public fun ln_sum_exp(x: u128, y: u128): u128 {
    let exp_x = exp(x);
    let exp_y = exp(y);
    let sum = exp_x + exp_y;
    ln(sum)
}

/// Convert from regular u64 to fixed-point
public fun to_fixed(x: u64): u128 {
    (x as u128) * PRECISION
}

/// Convert from fixed-point to regular u64 (rounds down)
public fun from_fixed(x: u128): u64 {
    (x / PRECISION) as u64
}

/// Get precision constant
public fun precision(): u128 {
    PRECISION
}

#[test]
fun test_exp() {
    // Test e^0 = 1
    let result = exp(0);
    assert!(result == PRECISION, 0);

    // Test e^1 ≈ 2.718281828
    let one = to_fixed(1);
    let result = exp(one);
    // Should be close to E_PRECISION
    let diff = if (result > E_PRECISION) {
        result - E_PRECISION
    } else {
        E_PRECISION - result
    };
    assert!(diff < PRECISION / 1000, 1); // Within 0.1%
}

#[test]
fun test_ln() {
    // Test ln(1) = 0
    let result = ln(PRECISION);
    assert!(result == 0, 0);

    // Test ln(e) ≈ 1
    let result = ln(E_PRECISION);
    let one = to_fixed(1);
    let diff = if (result > one) {
        result - one
    } else {
        one - result
    };
    assert!(diff < PRECISION / 100, 1); // Within 1%
}

#[test]
fun test_fixed_point() {
    let five = to_fixed(5);
    let two = to_fixed(2);

    // Test multiplication: 5 * 2 = 10
    let product = fp_mul(five, two);
    assert!(from_fixed(product) == 10, 0);

    // Test division: 10 / 2 = 5
    let quotient = fp_div(product, two);
    assert!(from_fixed(quotient) == 5, 1);
}
