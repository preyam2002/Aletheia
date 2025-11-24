# Multi-Outcome Markets - START HERE

## Welcome!

You're looking at comprehensive documentation for the **Aletheia Multi-Outcome Prediction Market System** - a production-ready platform supporting prediction markets with 2-10 outcomes using LMSR (Logarithmic Market Scoring Rule) pricing.

## In 30 Seconds

- **What**: A blockchain-based prediction market platform
- **How**: Smart contracts (Move) + Backend (Node.js) + Frontend (React)
- **Outcomes**: Supports 2-10 possible outcomes per market
- **Pricing**: LMSR formula ensures well-calibrated probabilities
- **Status**: Production-ready with full test coverage

## Quick Links

### New to the System? (5-15 minutes)
1. **Read**: [`MULTI_OUTCOME_README.md`](./MULTI_OUTCOME_README.md)
2. **Then**: [`MULTI_OUTCOME_SUMMARY.md`](./MULTI_OUTCOME_SUMMARY.md)

### Want Visual Diagrams? (20-30 minutes)
→ **Read**: [`MULTI_OUTCOME_ARCHITECTURE.md`](./MULTI_OUTCOME_ARCHITECTURE.md)

### Need Complete Details? (1-2 hours)
→ **Read**: [`MULTI_OUTCOME_ANALYSIS.md`](./MULTI_OUTCOME_ANALYSIS.md)

### Navigation Guide?
→ **Read**: [`DOCUMENTATION_GUIDE.txt`](./DOCUMENTATION_GUIDE.txt)

## The System at a Glance

```
User Creates Market
    ↓
Frontend Form (2-10 outcomes)
    ↓
Smart Contract (Move)
    ├─ Validates parameters
    ├─ Initializes LMSR state
    └─ Emits MarketCreated event
    ↓
Backend Event Indexer
    ├─ Processes event
    ├─ Stores in MongoDB
    └─ Broadcasts via WebSocket
    ↓
Frontend UI Shows Market
    ├─ Lists outcomes with probabilities
    ├─ Buy/Sell interface
    └─ Portfolio tracking
    ↓
Users Trade
    ├─ Select outcome
    ├─ Specify amount
    └─ Share prices update via LMSR formula
    ↓
Oracle Resolves
    ├─ After close time
    ├─ Specifies winning outcome
    └─ Winners redeem at 1:1 ratio
```

## Key Concepts

**Outcome Indexing** (0-based throughout):
- Binary (2 outcomes): 0=YES, 1=NO
- Multi-outcome (3+): 0=First, 1=Second, ..., N-1=Last

**LMSR Pricing**:
- Cost: `C(q) = b * ln(sum(e^(q_i/b)))`
- Probability: `P(i) = e^(q_i/b) / sum(e^(q_j/b))`
- Minimum funding: `b * ln(N)`

**Fee Structure**: 0.3% on all trades

## Main Components

### Smart Contracts
- **File**: `contracts/sources/lmsr_market.move`
- **Lines**: 1400+
- **Supports**: 2-10 outcomes in single contract

### Backend
- **Models**: Market, Trade, Position, ProbabilitySnapshot
- **Services**: EventIndexer, event handlers, analytics
- **Routes**: Portfolio, sealed markets, analytics

### Frontend
- **Components**: MultiOutcomeMarketForm, MultiOutcomeTradingPanel
- **Utilities**: LMSR calculations, fee handling, privacy
- **Hooks**: usePortfolio for position tracking

### Tests
- **File**: `e2e/src/multi-outcome.e2e.test.ts`
- **Coverage**: 7 test scenarios including 3-outcome and 5-outcome markets

## Documentation Files

| File | Purpose | Length | Read Time |
|------|---------|--------|-----------|
| `MULTI_OUTCOME_README.md` | Navigation & quick ref | 245 lines | 5-10 min |
| `MULTI_OUTCOME_SUMMARY.md` | Executive overview | 201 lines | 10-15 min |
| `MULTI_OUTCOME_ARCHITECTURE.md` | Visual flows & diagrams | 682 lines | 20-30 min |
| `MULTI_OUTCOME_ANALYSIS.md` | Complete tech reference | 1112 lines | 1-2 hours |
| `DOCUMENTATION_GUIDE.txt` | Navigation guide | 400+ lines | 10-15 min |

**Total**: 2,240+ lines of documentation

## Recommended Learning Path

### Path 1: Quick Overview (30 minutes)
```
START_HERE.md (this file)
    ↓
MULTI_OUTCOME_README.md
    ↓
MULTI_OUTCOME_SUMMARY.md
    ↓
MULTI_OUTCOME_ARCHITECTURE.md (diagrams only)
```

### Path 2: Full Understanding (2 hours)
```
MULTI_OUTCOME_README.md
    ↓
MULTI_OUTCOME_SUMMARY.md
    ↓
MULTI_OUTCOME_ARCHITECTURE.md
    ↓
MULTI_OUTCOME_ANALYSIS.md
    ↓
Review source files mentioned in Analysis
```

### Path 3: Implementation Focus (1.5 hours)
```
MULTI_OUTCOME_ANALYSIS.md
    ├─ § 1: Smart Contracts
    ├─ § 2: Backend
    ├─ § 3: Frontend
    ├─ § 4: E2E Tests
    └─ Review corresponding source files
```

## Key Files in Repository

### Smart Contracts
```
contracts/sources/lmsr_market.move
├─ LMSRMarket struct
├─ create_market() function
├─ buy_shares() function
├─ sell_shares() function
├─ resolve_market() function
└─ redeem() function
```

### Backend
```
backend/src/
├─ models/
│  ├─ Market.ts (multi-outcome fields)
│  ├─ Trade.ts (outcomeIndex support)
│  └─ Position.ts
├─ services/
│  ├─ eventHandlers.ts
│  └─ EventIndexer.ts
└─ routes/
   ├─ portfolio.ts
   ├─ sealedMarkets.ts
   └─ analytics.ts
```

### Frontend
```
frontend/src/
├─ components/
│  ├─ MultiOutcomeMarketForm.tsx
│  ├─ MultiOutcomeTradingPanel.tsx
│  └─ LMSRMarketCard.tsx
├─ hooks/
│  └─ usePortfolio.ts
└─ lib/
   └─ lmsr.ts
```

### Tests
```
e2e/src/
└─ multi-outcome.e2e.test.ts
```

## Quick Facts

- **Market Types**: Binary (2) or Multi-outcome (3-10)
- **Pricing Model**: LMSR (Logarithmic Market Scoring Rule)
- **Blockchain**: Sui
- **Backend**: Node.js + MongoDB
- **Frontend**: React + Next.js
- **Fee**: 0.3% on all trades
- **Status**: Production-ready

## Common Questions

**Q: What's a multi-outcome market?**
A: A prediction market where users bet on which of 2-10 possible outcomes will occur.

**Q: How is the price calculated?**
A: Using LMSR formula: Cost = b * ln(sum of exponentials). Probabilities always sum to 100%.

**Q: How are positions tracked?**
A: Trades are recorded with outcomeIndex (0 to N-1), aggregated into positions by market and outcome.

**Q: What happens after market closes?**
A: Trading stops. After resolveTime, oracle specifies winning outcome. Users with winning shares redeem at 1:1 ratio.

**Q: Can I see all details?**
A: Yes! See `MULTI_OUTCOME_ANALYSIS.md` for complete technical reference.

## Getting Started

1. **To Understand**: Read `MULTI_OUTCOME_README.md`
2. **To Visualize**: Read `MULTI_OUTCOME_ARCHITECTURE.md`
3. **To Implement**: Read `MULTI_OUTCOME_ANALYSIS.md`
4. **To Deploy**: Follow checklist in `MULTI_OUTCOME_README.md`

## Support

All documentation is in this directory. Choose based on your needs:
- **Overview needed?** → `MULTI_OUTCOME_README.md`
- **Visual learner?** → `MULTI_OUTCOME_ARCHITECTURE.md`
- **Need details?** → `MULTI_OUTCOME_ANALYSIS.md`
- **Navigation help?** → `DOCUMENTATION_GUIDE.txt`

---

**Status**: Production-ready  
**Version**: 1.0  
**Last Updated**: 2025-11-22

Happy learning! Start with [MULTI_OUTCOME_README.md](./MULTI_OUTCOME_README.md)
