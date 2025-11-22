# Multi-Outcome Markets - Complete Documentation

This directory contains comprehensive documentation for the Aletheia multi-outcome prediction market system.

## Quick Navigation

### For Different Audiences

**Executive/Overview (5-10 minutes)**
- Read: `MULTI_OUTCOME_SUMMARY.md`
- Quick overview of architecture, key concepts, and file locations

**Architects/System Design (20-30 minutes)**
- Read: `MULTI_OUTCOME_ARCHITECTURE.md`
- Visual diagrams, data flows, state machines, component interactions

**Developers/Implementation (1-2 hours)**
- Read: `MULTI_OUTCOME_ANALYSIS.md`
- Complete technical deep-dive with code examples, all API details

**For Specific Tasks**
- Contract development → MULTI_OUTCOME_ANALYSIS.md § 1
- Backend API → MULTI_OUTCOME_ANALYSIS.md § 2
- Frontend UI → MULTI_OUTCOME_ANALYSIS.md § 3
- Testing → MULTI_OUTCOME_ANALYSIS.md § 4

## Document Overview

### 1. MULTI_OUTCOME_SUMMARY.md (Quick Reference)
**Purpose:** High-level overview for quick understanding
**Length:** ~300 lines
**Contains:**
- Core architecture overview
- Key concepts (outcome indexing, probability, market types)
- Data flow diagrams
- Critical details (min funding, fees, position tracking)
- File locations summary
- Testing coverage
- Deployment notes
- Performance metrics

### 2. MULTI_OUTCOME_ARCHITECTURE.md (Visual Guide)
**Purpose:** System diagrams and detailed flows
**Length:** ~500 lines  
**Contains:**
- Complete system architecture diagram
- Market creation flow (7 steps)
- Trading flow (8 steps)
- State machine diagrams
- Outcome indexing conventions
- Component interactions
- ASCII art visualizations

### 3. MULTI_OUTCOME_ANALYSIS.md (Complete Reference)
**Purpose:** Comprehensive technical documentation
**Length:** ~2000 lines
**Contains:**
- Executive summary
- Smart contract implementation (Move code)
- Backend implementation (Node.js/MongoDB)
- Frontend implementation (React)
- E2E test scenarios
- Data structures and patterns
- End-to-end flows
- Critical implementation details
- Scalability notes
- Testing patterns
- Deployment checklist
- File structure summary
- Key takeaways

## Key Files in Codebase

### Smart Contracts
- `/contracts/sources/lmsr_market.move` - Main contract (1400+ lines)
- Supports 2-10 outcome markets with LMSR pricing

### Backend
- `/backend/src/models/Market.ts` - Multi-outcome market schema
- `/backend/src/models/Trade.ts` - Trade records with outcome index
- `/backend/src/services/eventHandlers.ts` - Event processing logic
- `/backend/src/routes/portfolio.ts` - Position aggregation
- `/backend/src/routes/sealedMarkets.ts` - Privacy-aware endpoints

### Frontend
- `/frontend/src/components/MultiOutcomeMarketForm.tsx` - Market creation
- `/frontend/src/components/MultiOutcomeTradingPanel.tsx` - Trading UI
- `/frontend/src/lib/lmsr.ts` - LMSR calculations
- `/frontend/src/hooks/usePortfolio.ts` - Portfolio management

### E2E Tests
- `/e2e/src/multi-outcome.e2e.test.ts` - Comprehensive test suite

## Understanding the System

### Basic Concepts

**Outcome Indexing (0-based)**
```
Binary (2 outcomes):   0 = YES, 1 = NO
Multi (3+ outcomes):   0 = First, 1 = Second, ..., N-1 = Last
```

**Probability Model (LMSR)**
```
Cost function:       C(q) = b * ln(sum(e^(q_i/b)))
Probability:         P(i) = e^(q_i/b) / sum(e^(q_j/b))
Minimum funding:     C(0..0) = b * ln(N)
```

**Data Units**
```
MIST = smallest unit (1 SUI = 1 billion MIST)
Probability = basis points (0-10000, where 10000 = 100%)
```

### Typical Workflows

**Creating a 3-Outcome Market**
1. User specifies: question, 3 outcomes, liquidity (b), funding
2. Frontend calculates: min cost = b * ln(3) ≈ 0.001099 SUI per unit b
3. User confirms and signs
4. Contract: emits MarketCreated event
5. Backend: indexes market as "multi-outcome" type
6. Frontend: displays market with 3 options at ~33.33% each

**Trading on Multi-Outcome Market**
1. User selects outcome by index (0-2 for 3-outcome)
2. Specifies amount to spend or shares to sell
3. Frontend calculates using LMSR: shares = f(cost, outcome_index)
4. User signs buy_shares or sell_shares transaction
5. Contract: updates outcome_shares[outcome_index], calculates new probability
6. Event: emits SharesPurchased with new_probability
7. Backend: creates Trade record, updates Position, updates ProbabilitySnapshot
8. Frontend: polls portfolio, shows updated position with new P/L

**Market Resolution**
1. After resolveTime, oracle calls resolve_market(winning_outcome_index)
2. Contract: sets is_resolved=true, winning_outcome=index
3. Event: emits MarketResolved
4. Backend: updates Market.isResolved and Market.winningOutcomeIndex
5. Winners (users with winning_outcome shares) can redeem
6. Payout: 1 share = 1 SUI regardless of buy price

### Critical Design Patterns

**Backward Compatibility**
- Binary markets (2 outcomes) use same code path as multi-outcome
- Position field always "YES"/"NO" for historical reasons
- outcome_index 0 → YES, outcome_index 1 → NO
- Can extend in future to store outcome_index directly

**Event-Driven State**
- All state changes originate from blockchain events
- Backend subscribes to contract events
- Event handler: parse event → validate → update DB → broadcast WebSocket
- Frontend listens to WebSocket for real-time updates

**Real-Time Synchronization**
- WebSocket broadcasts for instant updates
- Frontend polling every 5 seconds as fallback
- Probability updates on every trade
- Portfolio P/L recalculated with each probability change

## Common Questions

**Q: What's the maximum number of outcomes?**
A: Currently 10. Limited by VecMap performance in Move. Can be extended by optimizing contract.

**Q: How are multi-outcome positions tracked?**
A: Trades are stored with outcomeIndex (0-N). Positions aggregate trades by marketId and outcomeIndex. Binary "YES"/"NO" representation maintained for backward compatibility.

**Q: How is probability calculated for multi-outcome?**
A: Using LMSR formula: P(i) = e^(q_i/b) / sum(e^(q_j/b)). Always sums to 100% across all outcomes.

**Q: What's the fee structure?**
A: 0.3% of transaction cost on buys and sells. Collected through protocol_treasury module.

**Q: Can users trade after market closes?**
A: No. Trading stops at closeTime. After resolveTime, only winners can redeem (1:1 payout).

**Q: How is P/L calculated?**
A: currentValue = shares * currentPrice. unrealizedPnL = currentValue - totalCost. currentPrice is derived from latest probability.

**Q: What happens if no one buys a certain outcome?**
A: That outcome stays at 0 shares. Its probability = 0%. Other outcomes share the probability space.

## Deployment Checklist

- [ ] Deploy Move contract (get PACKAGE_ID)
- [ ] Create Treasury and Oracle capabilities
- [ ] Set PACKAGE_ID in environment
- [ ] Start EventIndexer service
- [ ] Configure WebSocket service
- [ ] Deploy backend API
- [ ] Set up MongoDB
- [ ] Deploy frontend
- [ ] Configure all env vars
- [ ] Run E2E tests
- [ ] Monitor event processing

## Testing

Complete E2E test coverage in `/e2e/src/multi-outcome.e2e.test.ts`:
- Create 3-outcome market
- Create 5-outcome market
- Buy shares for each outcome
- Verify probability calculations
- Resolve market to winning outcome
- Redeem winnings
- Verify backend API indexing

Run: `npm run test:e2e`

## Performance Notes

**Contract**: O(N) where N = outcome count (2-10)
**Backend**: Event processing real-time, API queries ~100-1000ms
**Frontend**: 5-second portfolio refresh, WebSocket for instant updates
**Scalability**: Can handle 100s of concurrent markets, 1000s of users

## Architecture Highlights

1. **Unified Implementation**: Single contract, single market type, supports 2-10 outcomes
2. **LMSR Pricing**: Mathematically sound probability model
3. **Event-Driven**: Blockchain → events → backend → database → WebSocket → frontend
4. **Privacy Ready**: Sealed market support for sensitive outcomes
5. **Fully Indexed**: Every trade on-chain and in database
6. **Real-Time**: WebSocket updates keep frontend in sync
7. **Auditable**: Complete trade history and state transitions
8. **Extensible**: Can grow to more outcomes with contract optimization

## Next Steps

1. **To Understand**: Read MULTI_OUTCOME_SUMMARY.md
2. **To Visualize**: Read MULTI_OUTCOME_ARCHITECTURE.md  
3. **To Implement**: Read MULTI_OUTCOME_ANALYSIS.md
4. **To Deploy**: Follow deployment checklist in this file
5. **To Test**: Run E2E test suite

---

Last Updated: 2025-11-22
System Version: 1.0 (Supports 2-10 outcomes)
Status: Production Ready
