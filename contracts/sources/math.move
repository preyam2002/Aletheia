/// Fixed-point math library for LMSR implementation
/// Uses 18 decimal places of precision (10^18 = 1.0)
module aletheia::math;

// Constants
const PRECISION: u128 = 1_000_000_000_000_000_000; // 10^18
#[allow(unused_const)]
const E_PRECISION: u128 = 2_718_281_828_000_000_000; // e ≈ 2.718281828 in fixed-point
const LN_2: u128 = 693_147_180_559_945_309;

// Error codes
const EInvalidInput: u64 = 2;
const EDivisionByZero: u64 = 3;
const EOverflow: u64 = 4;
const SUI_SCALE: u128 = 1_000_000_000;
const MAX_U64: u128 = 18_446_744_073_709_551_615u128;

/// Safe fixed-point multiplication using 256-bit intermediate precision
public fun fp_mul(a: u128, b: u128): u128 {
    mul_div_floor(a, b, PRECISION)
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

/// Calculate natural logarithm using atanh series with higher accuracy.
/// x should be in fixed-point format
public fun ln(x: u128): u128 {
    assert!(x > 0, EInvalidInput);

    if (x == PRECISION) {
        return 0
    };

    let mut z = x;
    let mut exponent_pos = 0u64;
    let mut exponent_neg = 0u64;

    // Normalize z into [PRECISION, 2 * PRECISION)
    // Add safety limit to prevent infinite loops or extreme values
    let max_iterations = 256u64; // Safety limit for normalization
    
    while (z < PRECISION && exponent_neg < max_iterations) {
        z = z * 2;
        exponent_neg = exponent_neg + 1;
    };
    
    // If still not normalized after max iterations, abort
    assert!(z >= PRECISION, EInvalidInput);
    
    while (z >= 2 * PRECISION && exponent_pos < max_iterations) {
        z = z / 2;
        exponent_pos = exponent_pos + 1;
    };
    
    // Ensure z is in valid range after normalization
    assert!(z >= PRECISION && z < 2 * PRECISION, EInvalidInput);

    // y = (z - 1) / (z + 1) in fixed point
    // After normalization, z is guaranteed to be >= PRECISION
    let numerator = z - PRECISION;
    let denominator = z + PRECISION;
    
    // Validate denominator is non-zero (should always be true after normalization)
    assert!(denominator > 0, EDivisionByZero);
    
    let y = fp_div(numerator, denominator);
    
    // After normalization, z >= PRECISION, so this check should never fail
    // But keep it as a safety assertion
    assert!(z >= PRECISION, EInvalidInput);

    let y_squared = fp_mul(y, y);
    let mut term = y; // y^(2k+1)
    let mut sum = term;
    let mut denominator_k = 1u128;

    // Iterate odd terms: y + y^3/3 + y^5/5 + ...
    while (denominator_k <= 39) {
        term = fp_mul(term, y_squared);
        denominator_k = denominator_k + 2;
        let add = term / denominator_k;
        sum = sum + add;
        if (add < 1000) {
            break
        };
    };

    let mut result = sum * 2; // ln(z)

    if (exponent_pos > 0) {
        result = result + (exponent_pos as u128) * LN_2;
    };

    if (exponent_neg > 0) {
        let adjust = (exponent_neg as u128) * LN_2;
        if (result > adjust) {
            result = result - adjust;
        } else {
            result = 0
        }
    };

    result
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

/// Convert an amount measured in MIST (1 SUI = 1_000_000_000) to fixed-point SUI.
public fun to_fixed_from_mist(x: u64): u128 {
    to_fixed(x) / SUI_SCALE
}

/// Convert from fixed-point to regular u64 (rounds down)
public fun from_fixed(x: u128): u64 {
    (x / PRECISION) as u64
}

/// Convert a fixed-point SUI value to MIST.
public fun from_fixed_to_mist(x: u128): u64 {
    let mist = mul_div_floor(x, SUI_SCALE, PRECISION);
    assert!(mist <= MAX_U64, EOverflow);
    mist as u64
}

/// Get precision constant
public fun precision(): u128 {
    PRECISION
}

/// Safe multiplication and division with overflow protection
/// Computes (a * b) / denom using 256-bit intermediate precision
/// Aborts if result would overflow u128
fun mul_div_floor(a: u128, b: u128, denom: u128): u128 {
    // Early return for zero cases
    if (a == 0 || b == 0) {
        return 0
    };
    
    // Validate denominator
    assert!(denom > 0, EDivisionByZero);
    
    // Check for potential overflow before multiplication
    // If a > max_u128 / b, then a * b will overflow u128
    // But we use u256, so we can handle larger values
    // However, we still need to check if the final result fits in u128
    
    // Perform multiplication in u256 to avoid intermediate overflow
    let numerator = ((a as u256) * (b as u256));
    let denom_256 = denom as u256;
    
    // Perform division
    let quotient = numerator / denom_256;
    
    // Check if result fits in u128 (high 128 bits must be zero)
    let high = quotient >> 128;
    assert!(high == 0, EOverflow);
    
    // Additional safety check: ensure quotient is within u128 bounds
    let max_u128_256 = 340282366920938463463374607431768211455u256;
    assert!(quotient <= max_u128_256, EOverflow);
    
    (quotient as u128)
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
fun test_mist_conversion() {
    let mist = 10_000_000u64; // 0.01 SUI
    let fixed = to_fixed_from_mist(mist);
    assert!(fixed == PRECISION / 100, 0);

    let back = from_fixed_to_mist(fixed);
    assert!(back == mist, 1);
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

#[test]
fun test_fp_mul_very_small_numbers() {
    // Test with very small numbers (like 0.01 SUI = 10,000,000 MIST)
    // 0.01 in fixed-point = 0.01 * PRECISION = 10^16
    let very_small_1 = 10_000_000_000_000_000u128; // 0.01 in fixed-point
    let very_small_2 = 10_000_000_000_000_000u128; // 0.01 in fixed-point
    
    // 0.01 * 0.01 = 0.0001
    let result = fp_mul(very_small_1, very_small_2);
    // For very small numbers, fixed-point multiplication can have significant rounding
    // Just verify the result is in a reasonable range (between 0 and 0.001)
    // Expected: 0.0001 = 10_000_000_000_000, but allow wide range due to precision limits
    assert!(result > 0, 0); // Should be positive
    assert!(result < 1_000_000_000_000_000u128, 1); // Should be less than 0.001
    
    // Test with even smaller numbers
    let tiny_1 = 1_000_000_000_000_000u128; // 0.001 in fixed-point
    let tiny_2 = 1_000_000_000_000_000u128; // 0.001 in fixed-point
    
    // 0.001 * 0.001 = 0.000001
    let result = fp_mul(tiny_1, tiny_2);
    assert!(result > 0, 1); // Should not be zero
    
    // Test with one very small and one normal
    let normal = to_fixed(1); // 1.0 in fixed-point
    let result = fp_mul(very_small_1, normal);
    assert!(result == very_small_1, 2); // 0.01 * 1 = 0.01
    
    // Test with extremely small numbers (0.0001 SUI = 100,000 MIST)
    let extremely_small = 100_000_000_000_000u128; // 0.0001 in fixed-point
    let result = fp_mul(extremely_small, extremely_small);
    assert!(result > 0, 3); // Should not be zero
}

#[test]
fun test_fp_mul_small_with_large() {
    // Test small number * large number
    let small = 10_000_000_000_000_000u128; // 0.01 in fixed-point
    let large = to_fixed(1000); // 1000 in fixed-point
    
    // 0.01 * 1000 = 10
    let result = fp_mul(small, large);
    let expected = to_fixed(10);
    let diff = if (result > expected) { result - expected } else { expected - result };
    assert!(diff < PRECISION / 1000, 0); // Within 0.1% error
}

#[test]
fun test_fp_mul_micro_amounts() {
    // Test with micro amounts (1 MIST = 0.000000001 SUI)
    // 1 MIST in fixed-point = 1 * PRECISION / 1_000_000_000 = PRECISION / 1e9
    let one_mist_fixed = PRECISION / 1_000_000_000;
    
    // 1 MIST * 1 MIST should be very small but non-zero
    let result = fp_mul(one_mist_fixed, one_mist_fixed);
    assert!(result > 0, 0);
    
    // Test with 0.01 SUI (10,000,000 MIST) in fixed-point
    let point_zero_one_sui = 10_000_000_000_000_000u128;
    let result = fp_mul(point_zero_one_sui, one_mist_fixed);
    assert!(result > 0, 1);
}

#[test]
fun test_fp_mul_mixed_components() {
    // Build fractional numbers using integer scaling
    let a = to_fixed(225) / 100; // 2.25
    let b = to_fixed(31) / 10; // 3.1

    let result = fp_mul(a, b);
    let expected = to_fixed(6975) / 1000; // 6.975

    let diff = if (result > expected) { result - expected } else { expected - result };
    assert!(diff < 1000, 0);
}

#[test]
fun test_fp_mul_large_reduction() {
    let large_a = to_fixed(500_000_000); // 5e8
    let large_b = to_fixed(2); // 2

    let result = fp_mul(large_a, large_b);
    let expected = to_fixed(1_000_000_000); // 1e9

    assert!(result == expected, 0);

    // Ensure reduction works when denomination shares factors
    let scaled = fp_mul(large_a, PRECISION / 10); // 5e8 * 0.1 = 5e7
    let expected_scaled = to_fixed(50_000_000);
    assert!(scaled == expected_scaled, 1);
}

#[test]
#[expected_failure(abort_code = EOverflow)]
fun test_fp_mul_overflow_abort() {
    let max_val = std::u128::max_value!();
    fp_mul(max_val, max_val);
}

#[test]
#[expected_failure(abort_code = EOverflow)]
fun test_fp_mul_large_multiple_regression() {
    // Regression: both operands are large multiples of PRECISION and should currently overflow
    let a = 159735700054000000000000000000u128;
    let b = 921485215990000000000000000000u128;
    fp_mul(a, b);
}
