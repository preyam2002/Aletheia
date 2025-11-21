# Contracts Code Audit Report

## Aletheia Prediction Markets Platform

**Date**: 2024  
**Scope**: Complete audit of all Move smart contracts  
**Total Contracts**: 10 modules  
**Total Lines**: ~3,500 lines of Move code

---

## 🔴 CRITICAL SECURITY ISSUES

### 1. **SEAL Decryption Implementation is Incomplete**

**Location**: `sealed_lmsr.move:373-400`

**Problem**: The `decrypt_with_seal()` function is a stub that doesn't actually perform decryption:

```move
fun decrypt_with_seal(...): vector<u8> {
    // ... verification code ...
    // In production, this would perform actual BLS12-381 threshold decryption
    // For this implementation, we return the ciphertext as-is
    // TODO: Implement actual BLS12-381 threshold decryption
    encrypted.ciphertext
}
```

**Impact**:

- **CRITICAL**: Encrypted trades are not actually decrypted
- The system returns ciphertext as plaintext, which will cause parsing errors
- Privacy guarantees are not actually enforced
- Market functionality will fail

**Recommendation**:

- Implement proper BLS12-381 threshold decryption using Sui's cryptographic primitives
- Or remove the sealed market feature until properly implemented
- Add comprehensive tests for decryption

---

### 2. **Missing Oracle Verification in Market Resolution**

**Location**: `lmsr_market.move:559-567`, `sealed_lmsr.move:316-338`

**Problem**: The `resolve_market()` and `resolve_sealed_market()` functions accept an `OracleCapability` but don't verify it:

```move
public fun resolve_market(
    market: &mut LMSRMarket,
    winning_outcome: u64,
    _oracle_cap: &OracleCapability,  // ← Parameter is ignored!
    ctx: &mut TxContext,
) {
    // No verification that sender has oracle capability
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, ENotYetResolvable);
    resolve_market_internal(market, winning_outcome, ctx);
}
```

**Impact**:

- **CRITICAL**: Anyone can resolve markets, not just oracles
- No access control on market resolution
- Potential for market manipulation
- Users can resolve markets to their advantage

**Recommendation**:

```move
public fun resolve_market(
    market: &mut LMSRMarket,
    winning_outcome: u64,
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    oracle::assert_is_oracle(oracle_cap, ctx);  // Add this check
    assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, ENotYetResolvable);
    resolve_market_internal(market, winning_outcome, ctx);
}
```

---

### 3. **Early Resolution Bypasses Time Check Without Oracle Verification**

**Location**: `early_resolution.move:44-70`

**Problem**: `resolve_early()` accepts `OracleCapability` but doesn't verify it:

```move
public fun resolve_early(
    market: &mut LMSRMarket,
    winning_outcome: u64,
    evidence_summary: String,
    _oracle_cap: &OracleCapability,  // ← Not verified!
    ctx: &mut TxContext,
) {
    // Oracle can resolve early before resolve_time
    lmsr_market::resolve_market_internal(market, winning_outcome, ctx);
    // ...
}
```

**Impact**:

- **CRITICAL**: Anyone can call early resolution
- No verification that caller is actually an oracle
- Early resolution can be abused

**Recommendation**: Add `oracle::assert_is_oracle(oracle_cap, ctx);` at the start of the function.

---

### 4. **Potential Integer Overflow in Math Operations**

**Location**: `math.move:183-193`

**Problem**: While `mul_div_floor` uses u256 for intermediate calculations, there are edge cases:

```move
fun mul_div_floor(a: u128, b: u128, denom: u128): u128 {
    if (a == 0 || b == 0) {
        return 0
    };
    let numerator = ((a as u256) * (b as u256));
    let denom_256 = denom as u256;
    let quotient = numerator / denom_256;
    let high = quotient >> 128;
    assert!(high == 0, EOverflow);  // This will abort, but may cause unexpected failures
    (quotient as u128)
}
```

**Impact**:

- **HIGH**: Large values could cause transaction aborts
- No graceful handling of overflow cases
- Could be exploited to cause DoS

**Recommendation**:

- Add better overflow detection before multiplication
- Consider using checked arithmetic
- Add more comprehensive tests for edge cases

---

### 5. **Missing Validation in Encrypted Object Parsing**

**Location**: `sealed_lmsr.move:434-442`

**Problem**: `parse_encrypted_object()` doesn't actually parse BCS-encoded data:

```move
fun parse_encrypted_object(bytes: vector<u8>): EncryptedObject {
    // In production, use BCS deserialize
    // For now, create a basic structure
    EncryptedObject {
        ciphertext: bytes,
        aad: vector::empty(),
        nonce: vector::empty(),
    }
}
```

**Impact**:

- **HIGH**: Invalid encrypted objects will be accepted
- No validation of structure
- Could lead to decryption failures or incorrect parsing

**Recommendation**:

- Implement proper BCS deserialization
- Validate structure before processing
- Add error handling for malformed data

---

## 🟡 HIGH PRIORITY ISSUES

### 6. **Error Code Conflicts Across Modules**

**Location**: All modules

**Problem**: Overlapping error codes make debugging difficult:

- `lmsr_market.move`: 1-13
- `sealed_lmsr.move`: 1-17 (overlaps with lmsr_market)
- `comments.move`: 1, 3-5 (skips 2)
- `math.move`: 2-4 (skips 1)
- `oracle_reputation.move`: 1-3
- `admin.move`: 1-2
- `protocol_treasury.move`: 1-2
- `early_resolution.move`: 1-2
- `oracle.move`: 1

**Impact**:

- Difficult to identify which module threw an error
- Frontend/backend error handling becomes complex
- Debugging is harder

**Recommendation**:

- Use module-specific error code ranges:
  - `lmsr_market`: 1000-1999
  - `sealed_lmsr`: 2000-2999
  - `comments`: 3000-3999
  - `math`: 4000-4999
  - etc.

---

### 7. **Inconsistent Access Control Patterns**

**Location**: Multiple modules

**Problem**: Different modules use different patterns for access control:

- `admin.move`: Uses `assert_admin()` helper
- `protocol_treasury.move`: Directly checks `treasury.admin == ctx.sender()`
- `oracle.move`: Has `assert_is_oracle()` but not always used
- `comments.move`: Directly checks `comment.author == ctx.sender()`

**Impact**:

- Inconsistent security model
- Some functions may miss access checks
- Harder to audit

**Recommendation**:

- Standardize on helper functions for access control
- Use capability-based patterns consistently
- Add access control checks to all sensitive functions

---

### 8. **Missing Input Validation in Several Functions**

**Location**: Multiple modules

**Examples**:

**`lmsr_market.move:276-356`** - `buy_shares()`:

- Validates `outcome_index < market.outcome_count` ✅
- Validates `quantity >= min_trade` ✅
- But doesn't validate that `quantity` is reasonable (could be extremely large)
- No validation that `close_time > created_at` or `resolve_time > close_time`

**`sealed_lmsr.move:215-313`** - `execute_sealed_trade()`:

- Validates outcome_index ✅
- Validates quantity >= min_trade ✅
- But doesn't validate `derived_keys.length() == threshold` before calling `decrypt_with_seal()`
- No validation of encrypted_trade structure

**Impact**:

- Potential for DoS attacks with extremely large values
- Invalid inputs could cause unexpected behavior
- Edge cases not handled

**Recommendation**:

- Add maximum value checks for quantities
- Validate time constraints on market creation
- Add comprehensive input validation

---

### 9. **Division by Zero Risk in Math Functions**

**Location**: `math.move:82-145` (ln function)

**Problem**: While there are checks, some edge cases might not be handled:

```move
public fun ln(x: u128): u128 {
    assert!(x > 0, EInvalidInput);
    // ... but what if x is very close to 0 after normalization?
}
```

**Impact**:

- Potential for unexpected aborts
- Edge cases in normalization could cause issues

**Recommendation**:

- Add more comprehensive edge case handling
- Test with very small values
- Add explicit checks for edge cases

---

### 10. **Incomplete SEAL Key Verification**

**Location**: `sealed_lmsr.move:404-431`

**Problem**: `verify_derived_keys()` doesn't actually verify keys match public keys:

```move
fun verify_derived_keys(...): vector<Element<G1>> {
    // ...
    // In production, verify the key matches the expected public key
    // using BLS signature verification
    // ...
}
```

**Impact**:

- **HIGH**: Invalid keys could be accepted
- No actual verification of key authenticity
- Security of sealed markets is compromised

**Recommendation**:

- Implement proper BLS signature verification
- Verify that derived keys match expected public keys
- Add comprehensive tests

---

## 🟢 MEDIUM PRIORITY ISSUES

### 11. **Inconsistent Function Naming**

**Problem**: Similar functionality uses different names:

- `lmsr_market::redeem()` vs `sealed_lmsr::claim_winnings()`
- `lmsr_market::get_probability()` vs `sealed_lmsr::get_probability()`

**Recommendation**: Standardize naming across modules.

---

### 12. **Missing View Functions**

**Location**: `admin.move`, `registry.move`

**Problem**: Some modules lack comprehensive view functions:

- `admin.move`: `get_all_admins()` only returns super admin (line 111-122)
- `registry.move`: Limited view functions

**Recommendation**: Add comprehensive view functions for all public data.

---

### 13. **Unused Registry Module**

**Location**: `registry.move`

**Problem**: The registry module doesn't appear to be used by other modules.

**Recommendation**:

- Integrate with market creation/resolution
- Or remove if not needed
- Document purpose if intentional

---

### 14. **Missing Documentation**

**Location**: Multiple modules

**Problem**: Some functions lack documentation:

- `math.move`: Minimal inline documentation
- `registry.move`: No module-level documentation
- Some internal functions lack comments

**Recommendation**: Add comprehensive documentation for all public functions.

---

### 15. **Inconsistent Event Emission**

**Problem**: Some state changes don't emit events:

- Admin removal emits event ✅
- But some market state changes might not emit events

**Recommendation**: Ensure all important state changes emit events.

---

## ✅ POSITIVE FINDINGS

### 1. **Good Access Control Patterns**

- `admin.move` has well-structured admin management
- Super admin protection is implemented
- Capability-based patterns are used (though inconsistently)

### 2. **Comprehensive Math Library**

- `math.move` has extensive fixed-point math implementation
- Good test coverage
- Handles edge cases reasonably well

### 3. **Good Event Structure**

- Events are well-structured
- Privacy-preserving events in sealed markets
- Good audit trail

### 4. **Input Validation**

- Most functions have input validation
- Error codes are used consistently (though codes overlap)
- Assertions are comprehensive

### 5. **Modular Design**

- Good separation of concerns
- Reusable components (math, treasury, oracle)
- Clear module boundaries

---

## 📊 METRICS

| Metric                 | Value                      |
| ---------------------- | -------------------------- |
| Total Contracts        | 10                         |
| Total Lines            | ~3,500                     |
| Critical Issues        | 5                          |
| High Priority Issues   | 5                          |
| Medium Priority Issues | 5                          |
| Security Score         | **C+** (Needs Improvement) |

---

## 🎯 PRIORITY MATRIX

| Issue                           | Priority    | Effort | Impact   | Recommendation                  |
| ------------------------------- | ----------- | ------ | -------- | ------------------------------- |
| SEAL decryption incomplete      | 🔴 Critical | High   | Critical | Implement or remove feature     |
| Missing oracle verification     | 🔴 Critical | Low    | Critical | Add `assert_is_oracle()` checks |
| Early resolution access control | 🔴 Critical | Low    | Critical | Add oracle verification         |
| Integer overflow edge cases     | 🔴 Critical | Medium | High     | Improve overflow handling       |
| Encrypted object parsing        | 🔴 Critical | Medium | High     | Implement proper BCS parsing    |
| Error code conflicts            | 🟡 High     | Medium | Medium   | Use module-specific ranges      |
| Inconsistent access control     | 🟡 High     | Low    | Medium   | Standardize patterns            |
| Missing input validation        | 🟡 High     | Medium | Medium   | Add comprehensive validation    |
| SEAL key verification           | 🟡 High     | High   | High     | Implement BLS verification      |
| Division by zero risks          | 🟡 High     | Low    | Medium   | Add edge case checks            |

---

## 🔧 RECOMMENDED FIXES

### Immediate (Critical)

1. **Add Oracle Verification**:

   ```move
   // In lmsr_market.move:559
   public fun resolve_market(
       market: &mut LMSRMarket,
       winning_outcome: u64,
       oracle_cap: &OracleCapability,
       ctx: &mut TxContext,
   ) {
       oracle::assert_is_oracle(oracle_cap, ctx);
       assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, ENotYetResolvable);
       resolve_market_internal(market, winning_outcome, ctx);
   }
   ```

2. **Fix Early Resolution**:

   ```move
   // In early_resolution.move:44
   public fun resolve_early(
       market: &mut LMSRMarket,
       winning_outcome: u64,
       evidence_summary: String,
       oracle_cap: &OracleCapability,
       ctx: &mut TxContext,
   ) {
       oracle::assert_is_oracle(oracle_cap, ctx);
       // ... rest of function
   }
   ```

3. **Implement or Remove SEAL Decryption**:
   - Either implement proper BLS12-381 threshold decryption
   - Or remove the sealed market feature until ready

### Short-term (High Priority)

1. **Standardize Error Codes**: Use module-specific ranges
2. **Standardize Access Control**: Use helper functions consistently
3. **Add Input Validation**: Comprehensive checks for all inputs
4. **Implement SEAL Key Verification**: Proper BLS signature verification

### Long-term (Medium Priority)

1. **Improve Documentation**: Add comprehensive docs
2. **Add More View Functions**: For better off-chain indexing
3. **Integrate Registry Module**: Or remove if unused
4. **Improve Test Coverage**: Add more edge case tests

---

## 📝 TESTING RECOMMENDATIONS

1. **Add Tests for**:

   - Oracle verification failures
   - Early resolution access control
   - SEAL decryption (when implemented)
   - Edge cases in math functions
   - Large value inputs
   - Invalid encrypted objects

2. **Integration Tests**:
   - Full market lifecycle
   - Multi-user scenarios
   - Error code handling
   - Event emission verification

---

## 🔒 SECURITY CHECKLIST

- [ ] Oracle verification on all resolution functions
- [ ] Access control on all sensitive functions
- [ ] Input validation on all public functions
- [ ] Error code standardization
- [ ] SEAL implementation complete
- [ ] Comprehensive test coverage
- [ ] Documentation complete
- [ ] Code review by security expert

---

## 📌 CONCLUSION

The contracts show good structure and design patterns, but have **critical security issues** that must be addressed before production deployment:

1. **Missing oracle verification** allows anyone to resolve markets
2. **Incomplete SEAL implementation** breaks sealed market functionality
3. **Access control inconsistencies** create security gaps

**Recommendation**: Address all critical issues before mainnet deployment. The codebase has a solid foundation but needs security hardening.

**Overall Security Rating**: **C+** (Needs Improvement)

---

_Report generated: 2024_
_Auditor: AI Code Review System_
