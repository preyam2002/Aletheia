# Multi-Outcome Market Implementation - Quick Summary

## Overview
Aletheia implements a unified LMSR-based prediction market system supporting 2-10 outcome markets with complete end-to-end integration across smart contracts, backend, frontend, and tests.

## Core Architecture

### Smart Contract (Move)
**File:** `/contracts/sources/lmsr_market.move`
- Single `LMSRMarket` struct handles all market types
- `outcome_shares: VecMap<u64, u64>` tracks shares per outcome (0 to N-1)
- `user_positions: Table<address, VecMap<u64, u64>>` tracks user shares per outcome
- Functions support arbitrary outcome counts (validated 2-10)
- LMSR formula: `C(q) = b * ln(sum(e^(q_i/b)))`

### Backend (Node.js/MongoDB)
**Key Files:**
- `models/Market.ts`: Multi-outcome fields (outcomes[], outcomeCount, winningOutcomeIndex)
- `models/Trade.ts`: Trade records with outcomeIndex (0-N)
- `services/eventHandlers.ts`: Processes blockchain events, determines market type
- `routes/portfolio.ts`: Aggregates positions from trades
- `routes/sealedMarkets.ts`: Privacy-aware market endpoints

### Frontend (React)
**Key Files:**
- `components/MultiOutcomeMarketForm.tsx`: Dynamic form for 2-10 outcomes
- `components/MultiOutcomeTradingPanel.tsx`: Buy/sell shares for each outcome
- `lib/lmsr.ts`: LMSR calculations (cost, refund, share estimation)
- `hooks/usePortfolio.ts`: Position tracking with 5-second refresh

## Key Concepts

### Outcome Indexing (0-based)
```
Binary (N=2):    0 = YES, 1 = NO
Multi (N>=3):    0 = Outcome 1, 1 = Outcome 2, ..., N-1 = Outcome N
```

### Probability (Basis Points)
```
Contract: 0-10000 (10000 = 100%)
Frontend: Display as percentage (5000 = 50%)
Database: Stored as basis points
```

### Market Types
```
outcome_count == 2  → marketType: "binary"
outcome_count >= 3  → marketType: "multi-outcome"
```

## Data Flow

### 1. Market Creation
```
User Input (2-10 outcomes)
    ↓
Frontend Validation (min funding = b * ln(N))
    ↓
Contract: create_market(outcomes[], b, funding)
    ↓
Event: MarketCreated (outcomes[], outcome_count)
    ↓
Backend: Save to MongoDB with marketType determination
    ↓
WebSocket Broadcast to UI
```

### 2. Trading
```
User selects outcome_index (0 to N-1)
    ↓
Call: buy_shares(outcome_index, payment_amount)
    ↓
Contract Updates:
  - outcome_shares[outcome_index] += quantity
  - user_positions[buyer][outcome_index] += quantity
    ↓
Event: SharesPurchased (outcome_index, quantity, new_probability)
    ↓
Backend:
  - Create Trade (outcomeIndex, isSell=false)
  - Update Position (shares, cost, avgEntryPrice)
  - Create ProbabilitySnapshot
    ↓
Frontend: Portfolio refresh shows new position
```

### 3. Resolution
```
After resolveTime, Oracle calls: resolve_market(winning_outcome)
    ↓
Contract sets: market.winning_outcome = Some(outcome_index)
    ↓
Event: MarketResolved (winning_outcome, winning_outcome_name)
    ↓
Backend: Update Market (isResolved=true, winningOutcomeIndex)
    ↓
User Redemption: redeem() → 1:1 payout for winning shares
```

## Critical Details

### Minimum Funding
```
For N outcomes: min_cost = b * ln(N)

ln values:
  ln(2) ≈ 0.693
  ln(3) ≈ 1.099
  ln(4) ≈ 1.386
  ...
  ln(10) ≈ 2.303
```

### Fee Structure
- 0.3% on all buys and sells
- Collected through protocol_treasury module
- Deducted from cost (for buy) or refund (for sell)

### Position Tracking
- Trades indexed by (marketId, outcomeIndex)
- Aggregated into Position records
- P/L calculated: currentValue - totalCost
- Portfolio refreshes every 5 seconds

### Backward Compatibility
- Binary markets use same code path as multi-outcome
- Position storage: always 'YES'/'NO' for position field
- outcome_index 0 → YES, outcome_index 1 → NO
- Special handling for probability inversion (NO probability = 10000 - prob)

## File Locations

### Contracts
```
/contracts/sources/lmsr_market.move (1400+ lines)
```

### Backend
```
/backend/src/models/Market.ts (outcome_count, outcomes[], winningOutcomeIndex)
/backend/src/models/Trade.ts (outcomeIndex field)
/backend/src/services/eventHandlers.ts (all event handlers)
/backend/src/routes/portfolio.ts (position aggregation)
/backend/src/routes/sealedMarkets.ts (privacy-aware endpoints)
```

### Frontend
```
/frontend/src/components/MultiOutcomeMarketForm.tsx (create market)
/frontend/src/components/MultiOutcomeTradingPanel.tsx (trading UI)
/frontend/src/lib/lmsr.ts (LMSR calculations)
/frontend/src/hooks/usePortfolio.ts (portfolio management)
```

### Tests
```
/e2e/src/multi-outcome.e2e.test.ts (comprehensive E2E tests)
```

## Testing Coverage

✓ 3-outcome market creation and trading
✓ 5-outcome market creation and trading
✓ Probability calculations across outcomes
✓ Market resolution to specific outcome
✓ Redemption with 1:1 payout
✓ API verification (backend indexing)
✓ Portfolio P/L calculations

## Deployment Notes

1. Deploy contract with PACKAGE_ID
2. Create Treasury and OracleCapability
3. Start EventIndexer (subscribes to events)
4. Set environment variables:
   - NEXT_PUBLIC_PACKAGE_ID
   - NEXT_PUBLIC_TREASURY_ID
   - NEXT_PUBLIC_ORACLE_ADDRESS
5. Run E2E tests to verify integration

## Performance Metrics

- Contract operations: O(N) where N = outcome count (2-10)
- Portfolio fetch: ~100-1000ms
- Event processing: Real-time with WebSocket broadcast
- Position aggregation: Cached after first fetch
- Frontend refresh: 5-second poll + real-time WebSocket

## Key Advantages

1. **Unified Implementation**: One contract handles all market types
2. **Calibrated Pricing**: LMSR ensures well-formed probability space
3. **Full Auditing**: Every trade recorded on-chain and indexed
4. **Privacy Support**: Sealed market support with SEAL/TEE
5. **Real-Time Updates**: WebSocket broadcasts for instant UI sync
6. **Portfolio Tracking**: Comprehensive position and P/L tracking
7. **Easy Extensibility**: Can extend to 11+ outcomes if needed

For detailed analysis, see: `/Users/preyam/repo/Aletheia/MULTI_OUTCOME_ANALYSIS.md`
