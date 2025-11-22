# Position Value Verification Guide

## Overview

This document explains the position value calculation system and how to verify that position values are being calculated correctly using on-chain LMSR mathematics.

## The Problem

Previously, position values were calculated using an approximation:

```
Position Value ≈ Shares × (Probability / 10000)
```

This approximation only works accurately when:
- Shares are small relative to total market liquidity
- The probability is close to the original purchase price
- Trade sizes are large (making individual trades negligible)

However, this can significantly undervalue or overvalue positions in real-world scenarios, especially:
- Early in a market's life (small liquidity)
- For large positions
- When probability has moved significantly since purchase

## The Solution: LMSR Cost Function

The LMSR (Logarithmic Market Scoring Rule) uses a mathematical cost function to determine fair value:

```
C(q) = b × ln(Σ(e^(q_i/b)))
```

Where:
- `b` = liquidity parameter (market's depth)
- `q_i` = shares sold for outcome i
- `e` = Euler's number (~2.71828)
- `ln` = natural logarithm

**Position Value = C(q_current) - C(q_after_selling_your_shares)**

This ensures positions are valued using the exact same logic the contract uses for buying/selling.

## New Contract Functions

### `calculate_position_refund(market, user, outcome_index)`

**Returns:** `(refund_before_fee, fee, refund_after_fee)`

Calculates what a user would get if they sold all their shares of an outcome right now.

**Usage in Move:**
```move
let (before_fee, fee, after_fee) = lmsr_market::calculate_position_refund(&market, user_address, 0);
// before_fee: Value before trading fee (in MIST)
// fee: Trading fee amount (in MIST)
// after_fee: Final value user would receive (in MIST)
```

### `get_position_value(market, user, outcome_index)`

**Returns:** `u64` (value in MIST after fees)

Simpler version that returns just the final value after fees.

### `get_binary_position_values(market, user)`

**Returns:** `(yes_value, no_value)`

Convenience function for binary markets that returns both YES and NO position values.

## On-Chain Event Data

The contract emits detailed events on every trade:

```rust
pub struct SharesPurchased {
    market_id: ID,
    buyer: address,
    outcome_index: u64,
    quantity: u64,        // Shares purchased (in MIST)
    cost: u64,            // Total cost (in MIST)
    fee: u64,             // Trading fee (in MIST)
    new_probability: u64, // New probability in basis points (0-10000)
}

pub struct SharesSold {
    market_id: ID,
    seller: address,
    outcome_index: u64,
    quantity: u64,        // Shares sold (in MIST)
    refund: u64,          // Refund amount (in MIST)
    fee: u64,             // Trading fee (in MIST)
    new_probability: u64, // New probability in basis points
}
```

**Key Points:**
- All quantities (`cost`, `refund`, `fee`) are in **MIST** (1 SUI = 1,000,000,000 MIST)
- Probabilities are in **basis points** (0-10000, where 5000 = 50%)
- These events are the source of truth for what actually happened on-chain

## Data Flow

### Current Flow (Approximate)
```
Event: SharesPurchased
  ↓
Backend saves Trade (quantity & cost in MIST)
  ↓
Portfolio API converts to SUI: cost / 1_000_000_000
  ↓
Frontend displays: shares × (probability / 10000)
```

### Improved Flow (Accurate)
```
Event: SharesPurchased
  ↓
Backend saves Trade (quantity & cost in MIST)
  ↓
Query on-chain: calculate_position_refund(market, user, outcome_index)
  ↓
Get actual value from LMSR cost function
  ↓
Return both approximate and actual values
```

## Using the Verification Script

### Command Line Tool

```bash
# Install dependencies
npm install

# Verify a specific market
npx tsx scripts/verify-position-values.ts <marketId>

# Verify position values for a user in a market
npx tsx scripts/verify-position-values.ts <marketId> <userAddress>
```

**Example:**
```bash
npx tsx scripts/verify-position-values.ts \
  0x123abc...def456 \
  0x789ghi...jkl012
```

### Expected Output

```
🔍 Position Value Verification Tool
=====================================
Network: https://fullnode.testnet.sui.io:443
Package ID: 0xef38b9b378...

📊 Analyzing Market: 0x123abc...def456
================================================================================

📈 Market Info:
  Outcome Count: 2
  Liquidity Parameter (b): 1.000000 SUI
  Outcomes: YES, NO

  Share Distribution:
    YES: 5000000000 MIST (5.000000 SUI)
    NO: 3000000000 MIST (3.000000 SUI)

👤 Checking position values for: 0x789ghi...jkl012
--------------------------------------------------------------------------------

Querying position values...

  YES:
    Value (before fee): 4.950000 SUI
    Fee: 0.015000 SUI
    Value (after fee): 4.935000 SUI

  NO:
    Value (before fee): 2.970000 SUI
    Fee: 0.009000 SUI
    Value (after fee): 2.961000 SUI

✅ Analysis complete!
```

## Using the Backend Helper

### In Node.js Code

```typescript
import {
  getActualPositionValue,
  comparePositionValues,
  getBinaryPositionValues,
} from "@/lib/positionValue";

// Get actual position value for a specific outcome
const value = await getActualPositionValue(
  "https://fullnode.testnet.sui.io:443",
  "0x123abc...marketId",
  "0x789ghi...userAddress",
  0, // outcome index (0 = YES)
  "0xef38b9b3...packageId"
);

if (value) {
  console.log(`After fee value: ${value.afterFee / 1_000_000_000} SUI`);
}

// Compare approximation with actual value
const comparison = comparePositionValues(
  5000000000, // userShares in MIST
  5000, // probability in basis points (50%)
  value?.afterFee || 0 // actual value from on-chain
);

console.log(`Approximate: ${comparison.approximation / 1_000_000_000} SUI`);
console.log(`Actual: ${comparison.actual / 1_000_000_000} SUI`);
console.log(`Difference: ${comparison.differencePercent.toFixed(2)}%`);
```

## Understanding the Numbers

### Example Calculation

**Scenario:**
- Market liquidity param `b` = 1.0 SUI (1,000,000,000 MIST)
- YES shares: 2.0 SUI
- NO shares: 3.0 SUI
- Current probability: 40% (4000 basis points)

**Approximate Calculation:**
```
User has 1.0 SUI of YES shares
Approximate Value = 1.0 × (4000 / 10000) = 0.4 SUI
```

**Actual LMSR Calculation:**
```
C(q_current) = b × ln(e^(2.0/1.0) + e^(3.0/1.0))
             = 1.0 × ln(7.389 + 20.086)
             = 1.0 × ln(27.475)
             = 1.0 × 3.314
             = 3.314 SUI (total market cost)

C(q_after_user_sells) = 1.0 × ln(e^(1.0/1.0) + e^(3.0/1.0))
                      = 1.0 × ln(2.718 + 20.086)
                      = 1.0 × ln(22.804)
                      = 1.0 × 3.127
                      = 3.127 SUI

User Refund = 3.314 - 3.127 = 0.187 SUI (before fee)
Fee (0.3%) = 0.187 × 0.003 = 0.00056 SUI
Final Value = 0.187 - 0.00056 = 0.18644 SUI
```

**Comparison:**
- Approximate value: 0.4 SUI ❌ (too high)
- Actual value: 0.186 SUI ✅ (accurate)
- Difference: 53% overvalued

## Integration Steps

To integrate accurate position values into the portfolio API:

1. **Update Portfolio Endpoint** (`backend/src/routes/portfolio.ts`):
   - Import `getActualPositionValue` from `lib/positionValue`
   - For each position, query the actual value instead of using approximation
   - Return both approximate and actual values for comparison

2. **Update Frontend** (`frontend/src/app/graph/[marketId]/page.tsx`):
   - Use `actualValue` from API instead of `shares × probability`
   - Show warning if difference is significant (>10%)

3. **Add Monitoring**:
   - Log large discrepancies for debugging
   - Alert if approximation deviates too much from actual

## Testing

Run the verification script on test markets:

```bash
# Build contracts
cd contracts && sui move build

# Deploy to testnet
# (update NEXT_PUBLIC_PACKAGE_ID in .env)

# Verify positions
npx tsx scripts/verify-position-values.ts <marketId> <userAddress>
```

## Performance Considerations

- Each call to `calculate_position_refund` is an on-chain read (no gas cost)
- Using `devInspectTransactionBlock` is performant for batch operations
- Cache results for 1-5 seconds to avoid excessive calls

## References

- LMSR Market Maker: https://en.wikipedia.org/wiki/Logarithmic_market_scoring_rule
- Cost Function: `contracts/sources/lmsr_market.move` lines 223-248
- Event Emission: `contracts/sources/lmsr_market.move` lines 77-95
- Backend Event Handling: `backend/src/services/eventHandlers.ts`
