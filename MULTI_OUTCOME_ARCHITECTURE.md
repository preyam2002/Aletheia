# Multi-Outcome Market System Architecture

## System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     FRONTEND (React/Next.js)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────────────┐  ┌──────────────────────┐              │
│  │  MultiOutcome        │  │  MultiOutcome        │              │
│  │  MarketForm          │  │  TradingPanel        │              │
│  │  (Create)            │  │  (Buy/Sell)          │              │
│  └──────┬───────────────┘  └──────┬───────────────┘              │
│         │                         │                               │
│         └─────────────┬───────────┘                               │
│                       │                                            │
│             ┌─────────▼──────────┐                                │
│             │  LMSR Library      │                                │
│             │  (Calculations)    │                                │
│             │  - Cost            │                                │
│             │  - Refund          │                                │
│             │  - Probability     │                                │
│             └────────────────────┘                                │
│                       │                                            │
│             ┌─────────▼──────────┐                                │
│             │  usePortfolio Hook │                                │
│             │  (5s polling)      │                                │
│             └────────────────────┘                                │
│                       │                                            │
└───────────────────────┼────────────────────────────────────────────┘
                        │ HTTP API Calls
                        │ WebSocket (Real-time)
                        │
┌───────────────────────▼────────────────────────────────────────────┐
│                   BACKEND (Node.js/Express)                        │
├────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │                     Event Indexer                           │  │
│  │  (Listens to blockchain events via SUI RPC)               │  │
│  │                                                             │  │
│  │  ┌──────────────┬──────────────┬──────────────┐            │  │
│  │  │  MarketCreated  SharesPurchased SharesSold │            │  │
│  │  │  Event Handler Event Handler   Event Handler│            │  │
│  │  └──┬───────────┴──┬───────────┴──┬───────────┘            │  │
│  │     │               │              │                         │  │
│  │     └───────┬───────┴──────┬───────┘                        │  │
│  │             │              │                                 │  │
│  │    ┌────────▼──────┬──────▼───────┐                         │  │
│  │    │  saveMarket   │  saveTrade   │                         │  │
│  │    │  MongoDB      │  MongoDB     │                         │  │
│  │    └────────┬──────┴──────┬───────┘                         │  │
│  │             │             │                                  │  │
│  │    ┌────────▼──────┬──────▼───────┐                         │  │
│  │    │ updatePosition│updateAnalytics                         │  │
│  │    │ ProbSnapshot  │              │                         │  │
│  │    └────────────────┴──────────────┘                         │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                               │                                     │
│  ┌────────────────────────────▼─────────────────────────────────┐ │
│  │                     API Routes                               │ │
│  │  GET  /api/markets/{marketId}      - Fetch market           │ │
│  │  GET  /api/portfolio?address=...   - User positions        │ │
│  │  GET  /api/sealed-markets          - Privacy markets       │ │
│  │  GET  /api/analytics/...           - Statistics            │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                               │                                     │
│  ┌────────────────────────────▼─────────────────────────────────┐ │
│  │                  MongoDB Collections                         │ │
│  │  ┌──────────────┬──────────────┬──────────────┐             │ │
│  │  │ Markets      │ Trades       │ Positions    │             │ │
│  │  │              │              │              │             │ │
│  │  │ - outcomes[] │ - outcome    │ - YES/NO     │             │ │
│  │  │ - outcome    │   Index      │ - shares     │             │ │
│  │  │   Count      │ - quantity   │ - totalCost  │             │ │
│  │  │ - winning    │ - isSell     │              │             │ │
│  │  │   Outcome    │ - cost       │              │             │ │
│  │  │   Index      │              │              │             │ │
│  │  └──────────────┴──────────────┴──────────────┘             │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                               │                                     │
└───────────────────────────────┼─────────────────────────────────────┘
                                │ RPC Calls / Event Subscriptions
                                │
┌───────────────────────────────▼─────────────────────────────────────┐
│                   BLOCKCHAIN (Sui Network)                          │
├────────────────────────────────────────────────────────────────────┐
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │              LMSR Market Smart Contract                     │  │
│  │  (File: /contracts/sources/lmsr_market.move)              │  │
│  │                                                             │  │
│  │  LMSRMarket {                                              │  │
│  │    outcomes: vector<String>,      // N outcome names       │  │
│  │    outcome_count: u64,            // 2-10                  │  │
│  │    outcome_shares: VecMap,        // shares per outcome    │  │
│  │    user_positions: Table,         // user -> outcome -> sh  │  │
│  │    liquidity_param: u64,          // b parameter           │  │
│  │    balance: Balance<SUI>,         // market SUI pool       │  │
│  │    is_resolved: bool,                                       │  │
│  │    winning_outcome: Option<u64>,                            │  │
│  │  }                                                          │  │
│  │                                                             │  │
│  │  Public Functions:                                          │  │
│  │  ┌────────────────────────────────────────────────────┐   │  │
│  │  │ create_market(outcomes[], b, funding)             │   │  │
│  │  │ buy_shares(outcome_index, payment_amount)         │   │  │
│  │  │ sell_shares(outcome_index, quantity)              │   │  │
│  │  │ resolve_market(winning_outcome, oracle_cap)       │   │  │
│  │  │ redeem()                                           │   │  │
│  │  └────────────────────────────────────────────────────┘   │  │
│  │                                                             │  │
│  │  Events Emitted:                                            │  │
│  │  ┌────────────────────────────────────────────────────┐   │  │
│  │  │ MarketCreated                                     │   │  │
│  │  │ SharesPurchased (outcome_index, new_probability)  │   │  │
│  │  │ SharesSold (outcome_index, new_probability)       │   │  │
│  │  │ MarketResolved (winning_outcome_index)            │   │  │
│  │  └────────────────────────────────────────────────────┘   │  │
│  │                                                             │  │
│  │  Math Functions:                                            │  │
│  │  ┌────────────────────────────────────────────────────┐   │  │
│  │  │ calculate_lmsr_cost(market) -> u64                │   │  │
│  │  │   C(q) = b * ln(sum(e^(q_i/b)))                 │   │  │
│  │  │                                                    │   │  │
│  │  │ calculate_probability(outcome_index) -> u64       │   │  │
│  │  │   P(i) = e^(q_i/b) / sum(e^(q_j/b))            │   │  │
│  │  │                                                    │   │  │
│  │  │ estimate_shares_for_payment(payment) -> u64       │   │  │
│  │  │   Binary search for max quantity                 │   │  │
│  │  └────────────────────────────────────────────────────┘   │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## Data Flow: Market Creation

```
┌──────────────────────────────────────────────────────────────────┐
│ MARKET CREATION FLOW                                              │
└──────────────────────────────────────────────────────────────────┘

Step 1: Frontend Input
─────────────────────
  User fills form:
  ├─ statement: "Which team will win?"
  ├─ outcomes: ["Team A", "Team B", "Draw"]
  ├─ outcome_count: 3
  ├─ liquidity_param: 1,000,000 MIST (b=0.001 SUI)
  ├─ initial_funding: 0.002 SUI (>= b*ln(3) ≈ 0.001099)
  ├─ closeTime: <timestamp>
  └─ resolveTime: <timestamp>

Step 2: Frontend Validation
────────────────────────────
  ✓ outcome_count >= 2 && <= 10
  ✓ liquidity_param >= 1,000,000
  ✓ initial_funding >= b * ln(N)
  ✓ resolveTime > closeTime

Step 3: Frontend Transaction
──────────────────────────────
  tx.moveCall({
    target: "PACKAGE::lmsr_market::create_market",
    arguments: [
      statement: "Which team will win?",
      outcomes: ["Team A", "Team B", "Draw"],
      closeTime: 1699000000000,
      resolveTime: 1700000000000,
      walrusCid: "QmXXXX",
      liquidityParam: 1000000,
      funding: Coin<SUI>(0.002 SUI)
    ]
  })
  
  User signs → Blockchain executes

Step 4: Contract Execution
──────────────────────────
  create_market() {
    ✓ Validate outcome_count: 3 (2-10) ✓
    
    Initialize:
      outcome_shares = {
        0: 0,  // Team A shares
        1: 0,  // Team B shares
        2: 0   // Draw shares
      }
      
      user_positions = Table.new()
    
    Calculate initial_cost:
      C(0,0,0) = b * ln(3)
                = 1,000,000 * 1.099
                = 1,099,000 MIST (≈0.001099 SUI)
    
    ✓ Verify funding >= initial_cost: 2,000,000 >= 1,099,000 ✓
    
    Store funding in market.balance
    
    Emit event: MarketCreated {
      market_id: 0x1234...,
      statement: "Which team will win?",
      outcomes: ["Team A", "Team B", "Draw"],
      outcome_count: 3,
      liquidity_param: 1000000,
      initial_funding: 2000000
    }
  }

Step 5: Event Indexing
──────────────────────
  EventIndexer listens to MarketCreated event
  
  Received event:
  {
    market_id: "0x1234abc",
    statement: "Which team will win?",
    outcomes: ["Team A", "Team B", "Draw"],
    outcome_count: 3,
    creator: "0x5678def",
    timestamp: 1698999999999
  }
  
  Fetch market object from blockchain:
    GET /objects/0x1234abc
    → market.closeTime
    → market.resolveTime
    → market.walrusCid
    → market.outcomes

Step 6: Backend Processing
───────────────────────────
  handleMarketCreatedEvents() {
    1. Parse event
    2. Determine marketType:
       outcome_count == 3 → "multi-outcome"
    3. Create Market document in MongoDB:
       {
         marketId: "0x1234abc",
         statement: "Which team will win?",
         outcomes: ["Team A", "Team B", "Draw"],
         outcomeCount: 3,
         marketType: "multi-outcome",
         liquidityParam: 1000000,
         initialFunding: 2000000,
         creator: "0x5678def",
         closeTime: 1699000000000,
         resolveTime: 1700000000000,
         isResolved: false,
         createdAt: 1698999999999
       }
    4. Create initial ProbabilitySnapshot:
       {
         marketId: "0x1234abc",
         timestamp: 1698999999999,
         probabilityYes: 3333, // ~33.33% per outcome (3 ways)
         qYes: 0,
         qNo: 0
       }
    5. Broadcast via WebSocket:
       { type: "MarketCreated", 
         marketId: "0x1234abc",
         statement: "Which team will win?"
       }
  }

Step 7: Frontend Display
────────────────────────
  WebSocket receives update
  → Trigger market list refresh
  → Fetch /api/markets/0x1234abc
  → Display market with:
    ├─ Question: "Which team will win?"
    ├─ Outcomes:
    │  ├─ Team A (33.33%)
    │  ├─ Team B (33.33%)
    │  └─ Draw (33.33%)
    ├─ Liquidity: 0.001 SUI
    ├─ Close time: <date>
    └─ Buy buttons for each outcome
```

## Data Flow: Trading

```
┌──────────────────────────────────────────────────────────────────┐
│ TRADING FLOW (BUY SHARES)                                         │
└──────────────────────────────────────────────────────────────────┘

Step 1: User Selection
───────────────────────
  User interface:
  [Team A Button (33.33%)]  ← User selects
  [Team B Button (33.33%)]
  [Draw Button (33.33%)]
  
  Input amount: 0.01 SUI
  
  Selected: outcome_index = 0 (Team A)

Step 2: Frontend Calculation
──────────────────────────────
  Using LMSR library:
  
  estimateSharesFromPayment(
    paymentSui: 0.01,
    currentQYes: 0,
    currentQNo: 0,
    currentQDraw: 0,
    outcomeToBuy: 0,
    liquidityParam: 1000000
  )
  
  Binary search finds:
  → ~9,050,000 MIST of shares can be bought
  → Cost: ~9,989,000 MIST ≈ 0.009989 SUI
  → Leaves room for fees + slippage

Step 3: Transaction Creation
──────────────────────────────
  paymentAmount = 0.01 SUI = 10,000,000 MIST
  
  tx.moveCall({
    target: "PACKAGE::lmsr_market::buy_shares",
    arguments: [
      market: 0x1234abc,
      treasury: 0x9999xxx,
      outcome_index: 0,          // Team A
      payment_amount: 10000000,  // in MIST
      payment: Coin<SUI>(0.01 SUI)
    ]
  })
  
  User signs → Blockchain executes

Step 4: Contract Execution
──────────────────────────
  buy_shares(market, treasury, 0, 10000000, payment_coin) {
    ✓ Validate: ctx.epoch_timestamp_ms() < market.closeTime ✓
    ✓ Validate: !market.is_resolved ✓
    ✓ Validate: outcome_index (0) < outcome_count (3) ✓
    
    1. Estimate shares for payment amount:
       quantity = estimate_shares_for_payment(0, 0, 0, 0, 10000000)
       → 9,050,000 MIST worth of shares
    
    2. Calculate actual cost:
       current_cost = C(0, 0, 0) = b * ln(3) ≈ 1,099,000
       
       new_state = {
         q0: 9,050,000,
         q1: 0,
         q2: 0
       }
       new_cost = C(9050000, 0, 0) ≈ 9,989,000
       
       actual_cost = new_cost - current_cost
                   ≈ 8,890,000 MIST
    
    3. Calculate fee:
       fee = actual_cost * 0.3% ≈ 26,670 MIST
    
    4. Verify payment:
       ✓ actual_cost + fee (≈8,916,670) <= payment (10,000,000) ✓
    
    5. Update market state:
       outcome_shares[0] += 9,050,000
       
       user_positions[buyer][0] = 9,050,000
    
    6. Calculate new probability for outcome 0:
       P(0) = e^(9050000/1000000) / sum(e^(qi/b))
            ≈ 0.95 (95%)
       
       Send as basis points: 9,500
    
    7. Handle payment:
       - Split cost into market
       - Split fee into treasury
       - Refund excess
    
    8. Emit event: SharesPurchased {
         market_id: 0x1234abc,
         buyer: 0x5678def,
         outcome_index: 0,
         quantity: 9050000,
         cost: 8890000,
         fee: 26670,
         new_probability: 9500
       }
  }

Step 5: Event Indexing
──────────────────────
  EventIndexer receives SharesPurchased event
  
  Parsed event:
  {
    market_id: "0x1234abc",
    buyer: "0x5678def",
    outcome_index: 0,
    quantity: 9050000,
    cost: 8890000,
    fee: 26670,
    new_probability: 9500,
    timestamp: 1699000000100
  }

Step 6: Backend Processing
───────────────────────────
  handleSharesPurchasedEvents() {
    1. Check for duplicate trades → Not found ✓
    
    2. Create Trade record:
       {
         marketId: "0x1234abc",
         trader: "0x5678def",
         outcomeIndex: 0,
         quantity: 9050000,
         cost: 8890000,
         timestamp: 1699000000100,
         probabilityAfter: 9500,
         isSell: false
       }
    
    3. Update Position:
       Find: Position(trader=0x5678def, marketId=0x1234abc)
       → Not found, create new:
       {
         trader: "0x5678def",
         marketId: "0x1234abc",
         position: "YES",        // outcome_index 0 → YES
         shares: 9050000,
         totalCost: 8890000,
         avgEntryPrice: 0.98,    // 8890000 / 9050000
         marketStatus: "active"
       }
    
    4. Create ProbabilitySnapshot:
       {
         marketId: "0x1234abc",
         timestamp: 1699000000100,
         probabilityYes: 3166,  // ~31.66% for YES
         qYes: 9050000,         // Not used for multi, but recorded
         qNo: 0
       }
    
    5. Update analytics:
       - Market: volume += 8890000
       - User: totalVolume += 8890000
    
    6. Broadcast via WebSocket:
       {
         type: "TradePurchased",
         marketId: "0x1234abc",
         trader: "0x5678def",
         outcome: "Team A",
         cost: 8890000,
         probability: 0.95
       }
  }

Step 7: Frontend Update
───────────────────────
  1. Transaction confirms
  2. Show success toast: "Bought Team A shares!"
  3. Trigger portfolio refresh
  4. usePortfolio hook refetches:
      GET /api/portfolio?address=0x5678def
      
      Response:
      {
        positions: [{
          marketId: "0x1234abc",
          statement: "Which team will win?",
          position: "YES",
          shares: 9050000,
          totalCost: 8890000,
          avgEntryPrice: 0.98,
          currentPrice: 0.95,
          currentValue: 8597500,
          unrealizedPnL: -292500,  // Currently underwater
          marketStatus: "active"
        }],
        summary: {
          totalPositions: 1,
          totalInvested: 8890000,
          currentValue: 8597500,
          unrealizedPnL: -292500
        }
      }
  5. Display updated portfolio
  6. Market display updates to show Team A at 95%

Step 8: Subsequent Traders
──────────────────────────
  When another user buys Team B (outcome_index: 1):
  - Market rebalances
  - Team A probability might decrease to 85%
  - Team B probability increases from 33% to 40%
  - Draw probability increases from 33% to 37%
  - First user's unrealizedPnL improves as probability changes
```

## State Transitions

```
┌────────────────────────────────────────────────────────────────┐
│ MARKET STATE MACHINE                                           │
└────────────────────────────────────────────────────────────────┘

Initial State:
┌─────────────┐
│   CREATED   │
│             │
│ outcomes[]  │
│ count=N     │
│ resolved=F  │
│ winner=None │
└──────┬──────┘
       │
       │ Can trade until closeTime
       │
       ├─ buy_shares(0..N-1)
       ├─ sell_shares(0..N-1)
       │
       ▼
   ┌─────────────┐
   │   TRADING   │
   │   (ACTIVE)  │
   │             │
   │ Time: now < closeTime
   │ isResolved: false
   │             │
   │ Each trade: │
   │ - Updates outcome_shares
   │ - Updates probabilities
   │ - Emits SharesPurchased/Sold
   └──────┬──────┘
          │
          │ After closeTime, users can't trade
          │ Wait for resolveTime
          │
          ▼
   ┌──────────────┐
   │   CLOSED     │
   │              │
   │ Time: now >= closeTime
   │ Can't trade anymore
   │ Awaiting resolution
   │              │
   │ After resolveTime:
   │ Oracle can call resolve_market()
   └──────┬───────┘
          │
          │ resolve_market(winning_outcome)
          │
          ▼
   ┌──────────────┐
   │  RESOLVED    │
   │              │
   │ isResolved: T│
   │ winner: idx  │
   │              │
   │ - Only winners can redeem
   │ - Redeem shares at 1:1 ratio
   │ - Creator can reclaim liquidity
   │              │
   │ redeem() for each winner
   │ reclaim_liquidity() by creator
   └──────┬───────┘
          │
          │ All redemptions complete
          │
          ▼
   ┌──────────────┐
   │   SETTLED    │
   │              │
   │ Market closed
   │ All payouts done
   └──────────────┘
```

## Outcome Indexing Convention

```
┌────────────────────────────────────────────────────────────────┐
│ OUTCOME INDEXING THROUGHOUT THE STACK                         │
└────────────────────────────────────────────────────────────────┘

BINARY MARKET (N=2):
  Contract:  outcome_index = 0 (YES) or 1 (NO)
  Event:     outcome_index: 0 or 1
  Database:  outcomeIndex: 0 or 1  →  position: "YES"/"NO"
  Frontend:  selectedOutcome: 0 or 1
  
  Mapping:
  0 ──→ "YES"   (First outcome)
  1 ──→ "NO"    (Second outcome)

MULTI-OUTCOME MARKET (N>=3):
  Contract:  outcome_index = 0..N-1
  Event:     outcome_index: 0..N-1, outcome name from market
  Database:  outcomeIndex: 0..N-1
  Frontend:  selectedOutcome: 0..N-1, shown with outcome name
  
  Example (N=4):
  0 ──→ "Team A"
  1 ──→ "Team B"
  2 ──→ "Team C"
  3 ──→ "Draw"

POSITION REPRESENTATION:
  Always: position: "YES" | "NO"  (for backward compatibility)
  
  For binary:
    outcome_index 0 → YES
    outcome_index 1 → NO
  
  For multi (special case):
    outcome_index 0 → YES
    outcome_index 1 → NO
    (outcome_index 2+ are not mapped to binary positions)
    → Could extend to store outcome_index directly in future
```

## Component Interaction

```
┌────────────────────────────────────────────────────────────────┐
│ FRONTEND COMPONENT RELATIONSHIPS                              │
└────────────────────────────────────────────────────────────────┘

Pages:
  /create-market
    └─ MultiOutcomeMarketForm
       └─ Validates outcomes (2-10)
       └─ Calculates min funding
       └─ Calls lmsr::create_market

  /markets/{marketId}
    ├─ LMSRMarketCard (displays market)
    │  └─ Shows outcomes with probabilities
    │  └─ Shows resolution status
    │
    └─ MultiOutcomeTradingPanel (trading)
       ├─ Displays outcomes with probabilities
       ├─ Buy/Sell toggle
       ├─ Outcome selection
       ├─ Amount input
       └─ Calls lmsr::buy_shares / sell_shares

  /portfolio
    └─ usePortfolio hook
       └─ Fetches /api/portfolio
       └─ Aggregates positions from all markets
       └─ Calculates P/L for each position
       └─ 5-second refresh polling

Shared Libraries:
  lmsr.ts
  ├─ calculateLMSRCost()
  ├─ calculateBuyCost()
  ├─ calculateSellRefund()
  └─ estimateSharesFromPayment()
  
  fees.ts
  ├─ calculateFee()
  └─ getTreasuryId()
  
  privacy.ts
  ├─ Privacy mode handling
  └─ Sealed market support
```

---

For implementation details, see `/Users/preyam/repo/Aletheia/MULTI_OUTCOME_ANALYSIS.md`
For quick reference, see `/Users/preyam/repo/Aletheia/MULTI_OUTCOME_SUMMARY.md`
