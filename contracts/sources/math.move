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
    // To avoid overflow, we need to check if a * b would exceed max_u128
    // max_u128 = 340282366920938463463374607431768211455 (2^128 - 1)

    // If either operand is 0, result is 0
    if (a == 0 || b == 0) {
        return 0
    };

    // Check if a * b would overflow: a * b > max_u128
    // This is equivalent to: a > max_u128 / b
    let max_u128 = 340282366920938463463374607431768211455u128;

    // Check if multiplication would overflow
    // We check if a > max_u128 / b, which means a * b > max_u128
    if (a > max_u128 / b) {
        // Would overflow, use safe division to avoid runtime error
        // Divide the larger value first to minimize precision loss
        if (a > b) {
            (a / PRECISION) * b
        } else {
            a * (b / PRECISION)
        }
    } else {
        // Safe to multiply directly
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

#[test]
fun test_fp_mul_basic() {
    // Test basic multiplications
    let one = to_fixed(1);
    let two = to_fixed(2);
    let ten = to_fixed(10);
    let hundred = to_fixed(100);

    // 1 * 2 = 2
    let result = fp_mul(one, two);
    assert!(from_fixed(result) == 2, 0);

    // 10 * 10 = 100
    let result = fp_mul(ten, ten);
    assert!(from_fixed(result) == 100, 1);

    // 100 * 2 = 200
    let result = fp_mul(hundred, two);
    assert!(from_fixed(result) == 200, 2);

    // 2 * 100 = 200 (commutative)
    let result = fp_mul(two, hundred);
    assert!(from_fixed(result) == 200, 3);
}

#[test]
fun test_fp_mul_zero() {
    let one = to_fixed(1);
    let zero = 0u128;

    // 0 * 1 = 0
    let result = fp_mul(zero, one);
    assert!(result == 0, 0);

    // 1 * 0 = 0
    let result = fp_mul(one, zero);
    assert!(result == 0, 1);

    // 0 * 0 = 0
    let result = fp_mul(zero, zero);
    assert!(result == 0, 2);
}

#[test]
fun test_fp_mul_fractional() {
    // Test fractional results
    let one = to_fixed(1);
    let half = PRECISION / 2; // 0.5 in fixed-point

    // 1 * 0.5 = 0.5
    let result = fp_mul(one, half);
    assert!(result == half, 0);

    // 0.5 * 0.5 = 0.25
    let quarter = PRECISION / 4;
    let result = fp_mul(half, half);
    assert!(result == quarter, 1);
}

#[test]
fun test_fp_mul_large_values() {
    // Test with large but safe values
    let thousand = to_fixed(1000);
    let million = to_fixed(1000000);

    // 1000 * 1000 = 1,000,000
    let result = fp_mul(thousand, thousand);
    assert!(from_fixed(result) == 1000000, 0);

    // 1000 * 1,000,000 = 1,000,000,000
    let result = fp_mul(thousand, million);
    assert!(from_fixed(result) == 1000000000, 1);
}

#[test]
fun test_fp_mul_overflow_protection() {
    // Test values that would overflow without protection
    let max_u128 = 340282366920938463463374607431768211455u128;

    // Test with values near overflow threshold
    // max_u128 / PRECISION ≈ 340282366920938463463
    let large_value_1 = 200000000000000000000u128; // 2e20, safe
    let large_value_2 = 200000000000000000000u128; // 2e20, safe

    // These should not overflow: 2e20 * 2e20 = 4e40, but we divide by PRECISION
    // Result = 4e40 / 1e18 = 4e22, which fits in u128
    let result = fp_mul(large_value_1, large_value_2);
    // Should be approximately 4e22
    assert!(result > 0, 0);

    // Test with very large values that require safe division path
    // Values larger than max_u128 / PRECISION will use safe division
    let very_large_1 = 500000000000000000000u128; // 5e20
    let very_large_2 = 500000000000000000000u128; // 5e20

    // This should use the safe division path and not panic
    let result = fp_mul(very_large_1, very_large_2);
    assert!(result > 0, 1);

    // Test with one very large and one small value
    let small = to_fixed(1);
    let result = fp_mul(very_large_1, small);
    assert!(result > 0, 2);

    // Test with maximum safe values
    // max_u128 / 2 is still safe for multiplication
    let half_max = max_u128 / 2;
    let small = PRECISION;
    let result = fp_mul(half_max, small);
    assert!(result > 0, 3);
}

#[test]
fun test_fp_mul_precision() {
    // Test that precision is maintained for reasonable values
    let one = to_fixed(1);
    let three = to_fixed(3);
    let third = PRECISION / 3; // 1/3 in fixed-point

    // 1 * 1/3 = 1/3
    let result = fp_mul(one, third);
    // Should be close to PRECISION / 3 (within rounding error)
    let diff = if (result > third) { result - third } else { third - result };
    assert!(diff < 10, 0); // Allow small rounding error

    // 3 * 1/3 = 1
    let result = fp_mul(three, third);
    let diff = if (result > PRECISION) { result - PRECISION } else { PRECISION - result };
    assert!(diff < 10, 1); // Should be very close to 1.0
}

#[test]
fun test_fp_mul_edge_cases() {
    // Test edge cases
    let max_safe = 340282366920938463463u128; // max_u128 / PRECISION

    // Test with values just below overflow threshold
    let near_max = max_safe - 1;
    let small = PRECISION;
    let result = fp_mul(near_max, small);
    assert!(result > 0, 0);

    // Test with values at overflow threshold
    let at_max = max_safe;
    let result = fp_mul(at_max, small);
    assert!(result > 0, 1);

    // Test with values just above overflow threshold (should use safe path)
    let above_max = max_safe + 1;
    let result = fp_mul(above_max, small);
    assert!(result > 0, 2);
}

#[test]
fun test_fp_mul_commutative() {
    // Test that multiplication is commutative
    let a = to_fixed(7);
    let b = to_fixed(13);

    let result_ab = fp_mul(a, b);
    let result_ba = fp_mul(b, a);

    assert!(result_ab == result_ba, 0);
    assert!(from_fixed(result_ab) == 91, 1); // 7 * 13 = 91
}
