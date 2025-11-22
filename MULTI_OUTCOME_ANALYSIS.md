# Multi-Market & Multi-Outcome Setup: Comprehensive Analysis

## Executive Summary

The Aletheia prediction market platform implements a unified LMSR (Logarithmic Market Scoring Rule) based market system that supports both binary (2 outcomes: YES/NO) and multi-outcome markets (3-10 outcomes). The implementation spans the entire stack: smart contracts, backend indexing, frontend UI, and E2E tests with seamless integration.

---

## 1. SMART CONTRACT IMPLEMENTATION

### File: `/Users/preyam/repo/Aletheia/contracts/sources/lmsr_market.move`

#### Core Data Structure

```move
public struct LMSRMarket has key {
    id: UID,
    statement: String,
    outcomes: vector<String>,           // List of outcome names
    outcome_count: u64,                 // Number of outcomes (2-10)
    creator: address,
    created_at: u64,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,                 // Evidence blob ID
    
    // LMSR parameters
    liquidity_param: u64,               // 'b' parameter
    outcome_shares: VecMap<u64, u64>,   // outcome_index -> total_shares_sold
    
    // User positions: user -> (outcome_index -> shares_owned)
    user_positions: Table<address, VecMap<u64, u64>>,
    
    // Balance and fees
    balance: Balance<SUI>,
    initial_cost: u64,
    total_fees_paid: u64,
    
    // Resolution
    is_resolved: bool,
    winning_outcome: Option<u64>,       // Index of winning outcome
}
```

#### Key Events

1. **MarketCreated**
   - Emitted when market is created
   - Includes: market_id, statement, outcomes vector, outcome_count, liquidity_param

2. **SharesPurchased**
   - Emitted on buy
   - Includes: market_id, buyer, outcome_index, quantity, cost, fee, new_probability

3. **SharesSold**
   - Emitted on sell
   - Includes: market_id, seller, outcome_index, quantity, refund, fee, new_probability

4. **MarketResolved**
   - Emitted on resolution
   - Includes: market_id, winning_outcome, winning_outcome_name, final_probability

#### Core Functions

**Market Creation**
```move
public fun create_market(
    statement: String,
    outcomes: vector<String>,          // N outcomes (2-10)
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    liquidity_param: u64,              // b parameter
    initial_funding: Coin<SUI>,
    ctx: &mut TxContext,
)
```

**LMSR Cost Calculation**
```move
// C(q) = b * ln(sum(e^(q_i/b)))
fun calculate_lmsr_cost(market: &LMSRMarket): u64
fun calculate_lmsr_cost_with_shares(...): u64
```

**Probability Calculation**
```move
// P(i) = e^(q_i/b) / sum(e^(q_j/b))
fun calculate_probability(market: &LMSRMarket, outcome_index: u64): u64
```

**Share Trading**
```move
// Buy shares for a specific outcome (indexed 0 to N-1)
public fun buy_shares(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    outcome_index: u64,                // 0 to outcome_count-1
    payment_amount: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
)

// Sell shares back to the market
public fun sell_shares(
    market: &mut LMSRMarket,
    treasury: &mut ProtocolTreasury,
    outcome_index: u64,
    quantity: u64,
    ctx: &mut TxContext,
)
```

**Market Resolution**
```move
// Oracle resolves market to a winning outcome
public fun resolve_market(
    market: &mut LMSRMarket,
    winning_outcome: u64,              // Index of winning outcome
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
)

// Binary market convenience function
public fun resolve_binary_market(
    market: &mut LMSRMarket,
    outcome: bool,                     // true = YES (0), false = NO (1)
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
)
```

**Redemption**
```move
// Winners redeem 1:1 for winning shares
public fun redeem(market: &mut LMSRMarket, ctx: &mut TxContext)

// Reclaim remaining liquidity
public fun reclaim_liquidity(market: &mut LMSRMarket, ctx: &mut TxContext)
```

#### Validation Rules

- Outcome count: 2-10 (enforced in `create_market`)
- Liquidity parameter: 1,000,000 MIST (0.001 SUI) to 10,000,000,000,000 MIST
- Minimum trade size: MAX(liquidity_param / 1000, 1,000,000 MIST)
- Market not resolved: checked before buy/sell
- Market closed: trading only allowed before closeTime

---

## 2. BACKEND IMPLEMENTATION

### 2.1 Database Models

#### File: `/Users/preyam/repo/Aletheia/backend/src/models/Market.ts`

```typescript
export interface IMarket extends Document {
  // Core fields
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  initialFunding?: number;
  
  // Market classification
  marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
  category?: string;
  
  // Multi-outcome specific
  outcomes?: string[];                 // List of outcome options
  outcomeCount?: number;               // Number of outcomes
  winningOutcomeIndex?: number;        // Index of winning outcome (0-N)
  
  // State
  isResolved: boolean;
  finalProbability?: number;
  currentProbability?: number;
  totalVolume?: number;
  
  // Privacy
  privacyMode?: "public" | "anonymous" | "private" | "tee_compute";
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
}
```

#### File: `/Users/preyam/repo/Aletheia/backend/src/models/Trade.ts`

```typescript
export interface ITrade extends Document {
  marketId: string;
  trader: string;
  outcomeIndex: number;                // 0 to outcome_count-1
  quantity: number;                    // Shares purchased/sold
  cost: number;                        // Cost in MIST
  timestamp: number;
  txDigest: string;
  probabilityAfter: number;            // New probability in basis points
  isSell?: boolean;                    // true for sell transactions
}
```

#### File: `/Users/preyam/repo/Aletheia/backend/src/models/Position.ts`

```typescript
export interface IPosition extends Document {
  trader: string;
  marketId: string;
  position: 'YES' | 'NO';              // Binary position (for legacy support)
  shares: number;
  totalCost: number;
  avgEntryPrice: number;
  currentPrice: number;
  unrealizedPnL: number;
  marketStatus: 'active' | 'closed' | 'resolved';
  lastUpdated: Date;
}
```

### 2.2 Event Handlers

#### File: `/Users/preyam/repo/Aletheia/backend/src/services/eventHandlers.ts`

**Market Creation Handler**
```typescript
export async function handleMarketCreatedEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  // For each event:
  // 1. Parse MarketCreated event
  // 2. Extract market_id, statement, outcomes[], outcome_count
  // 3. Fetch market object from Sui to get closeTime, resolveTime, walrusCid
  // 4. Determine marketType:
  //    - outcome_count == 2: "binary"
  //    - outcome_count > 2: "multi-outcome"
  // 5. Save market to MongoDB with all fields
  // 6. Create initial probability snapshot (50/50 for binary)
  // 7. Broadcast via WebSocket
}
```

**Shares Purchased Handler**
```typescript
export async function handleSharesPurchasedEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  // For each event:
  // 1. Extract: market_id, buyer, outcome_index, quantity, cost, fee, new_probability
  // 2. Create Trade record:
  //    - outcomeIndex: 0 to N-1
  //    - isSell: false
  // 3. Update or create Position:
  //    - For binary: outcome_index==0 -> YES, outcome_index==1 -> NO
  //    - For multi: store position by outcome_index
  // 4. Update analytics (market stats, user stats)
  // 5. Create ProbabilitySnapshot
  // 6. Broadcast via WebSocket with outcome name
}
```

**Shares Sold Handler**
```typescript
export async function handleSharesSoldEvents(
  events: SuiEvent[],
  client: SuiClient
): Promise<void> {
  // Similar to purchase but:
  // - isSell: true
  // - Reduces position shares (FIFO)
  // - Records refund as "cost"
}
```

**Market Resolved Handler**
```typescript
export async function handleMarketResolvedEvents(
  events: SuiEvent[]
): Promise<void> {
  // For each event:
  // 1. Update Market:
  //    - isResolved: true
  //    - winningOutcomeIndex: the winning outcome index
  //    - finalProbability: final probability in basis points
  // 2. Broadcast via WebSocket with:
  //    - market_id
  //    - winning_outcome (index)
  //    - winning_outcome_name (from event)
}
```

### 2.3 API Routes

#### File: `/Users/preyam/repo/Aletheia/backend/src/routes/portfolio.ts`

**Multi-Outcome Position Handling**
```typescript
// GET /api/portfolio?address=<wallet>
// Returns all positions for user across all markets

// Positions from multi-outcome markets:
// - Each trade creates a Position with:
//   - outcomeIndex stored implicitly (as "YES" for index 0, "NO" for index 1)
//   - For N>2 outcomes: outcome names stored separately in Market document
```

**Position Calculation from Trades**
```typescript
// buildPositionsFromTrades(address) groups trades by:
// 1. marketId
// 2. outcomeIndex (maps to YES/NO for binary, outcome name for multi)
// 3. Calculates aggregate shares and cost
// 4. Updates avg entry price and PnL
```

#### File: `/Users/preyam/repo/Aletheia/backend/src/routes/sealedMarkets.ts`

**Privacy-Aware Multi-Outcome Markets**
```typescript
// GET /sealed-markets/ - Returns sealed/private markets
// Hides individual trade details for privacy
// Returns aggregate data:
// - market_id, statement, outcomeCount, currentProbability
// - totalVolume (aggregate)
// - No individual trade data
```

### 2.4 Portfolio Service

#### File: `/Users/preyam/repo/Aletheia/backend/src/routes/portfolio.ts`

**Portfolio P/L Calculation for Multi-Outcome**

For each position:
1. Current price calculated from latest probability snapshot
2. For binary markets: price = probability (for YES), 1-probability (for NO)
3. For multi-outcome: each outcome has independent probability
4. Unrealized PnL = current_value - total_cost

```typescript
const currentPrice = position.position === 'YES'
  ? latestProb.probabilityYes / 10000
  : (10000 - latestProb.probabilityYes) / 10000;

const currentValue = sharesInSui * currentPrice;
const unrealizedPnL = currentValue - totalCostInSui;
```

---

## 3. FRONTEND IMPLEMENTATION

### 3.1 Multi-Outcome Market Form

#### File: `/Users/preyam/repo/Aletheia/frontend/src/components/MultiOutcomeMarketForm.tsx`

**Key Features:**
- Dynamic outcome input (2-10 outcomes)
- Add/remove outcome buttons
- Liquidity parameter input (MIST)
- Initial funding validation

**Minimum Funding Calculation**
```typescript
// C = b * ln(N)
const lnValues: { [key: number]: number } = {
  2: 0.693,
  3: 1.099,
  4: 1.386,
  5: 1.609,
  6: 1.792,
  7: 1.946,
  8: 2.079,
  9: 2.197,
  10: 2.303,
};

const lnN = lnValues[outcomeCount];
const minCostMist = Math.ceil(b * lnN);
```

**Transaction Structure**
```typescript
tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_market::create_market`,
  arguments: [
    tx.pure.string(statement),
    tx.pure.vector('string', filledOutcomes),  // All N outcomes
    tx.pure.u64(closeTimeMs),
    tx.pure.u64(resolveTimeMs),
    tx.pure.string(evidence),
    tx.pure.u64(parseInt(liquidityParam)),
    tx.pure.string("general"),                 // Category/topic
    fundingCoin,
  ],
});
```

### 3.2 Multi-Outcome Trading Panel

#### File: `/Users/preyam/repo/Aletheia/frontend/src/components/MultiOutcomeTradingPanel.tsx`

**Interface**
```typescript
interface MultiOutcomeTradingPanelProps {
  market: {
    marketId: string;
    outcomes: string[];                // List of outcome names
    outcomeCount: number;
    isResolved: boolean;
    closeTime: number;
  };
  probabilities?: number[];            // Probability for each outcome (0-10000)
  userShares?: { [outcomeIndex: number]: number };  // Shares per outcome
  onRefresh?: () => void;
}
```

**Buy/Sell Logic**
- User selects outcome by clicking outcome button
- Outcome color-coded for visual distinction
- For buy: user specifies SUI amount to spend
- For sell: user specifies share quantity to sell

**Transaction Examples**

Buy shares:
```typescript
tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_market::buy_shares`,
  arguments: [
    tx.object(market.marketId),
    tx.object(treasuryId),
    tx.pure.u64(selectedOutcome),      // 0 to N-1
    tx.pure.u64(paymentMist),
    paymentCoin,
  ],
});
```

Sell shares:
```typescript
tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_market::sell_shares`,
  arguments: [
    tx.object(market.marketId),
    tx.object(treasuryId),
    tx.pure.u64(selectedOutcome),      // 0 to N-1
    tx.pure.u64(sharesMist),
  ],
});
```

### 3.3 LMSR Utility Library

#### File: `/Users/preyam/repo/Aletheia/frontend/src/lib/lmsr.ts`

**Core Functions**

1. **calculateLMSRCost** - Calculates cost for current state
```typescript
export function calculateLMSRCost(
  qYes: number,      // Shares of outcome 0 (in MIST)
  qNo: number,       // Shares of outcome 1 (in MIST)
  liquidityParam: number  // b parameter (in MIST)
): number {
  // C(q) = b * ln(e^(q0/b) + e^(q1/b) + ... + e^(qN/b))
}
```

2. **calculateBuyCost** - Cost to buy N shares of an outcome
```typescript
export function calculateBuyCost(
  currentQYes: number,
  currentQNo: number,
  outcomeToBuy: 0 | 1,
  sharesToBuy: number,
  liquidityParam: number
): number {
  // Returns: C(new_state) - C(current_state)
}
```

3. **calculateSellRefund** - Refund for selling N shares
```typescript
export function calculateSellRefund(
  currentQYes: number,
  currentQNo: number,
  outcomeToSell: 0 | 1,
  sharesToSell: number,
  liquidityParam: number
): number {
  // Returns: C(current_state) - C(new_state)
}
```

4. **estimateSharesFromPayment** - Estimate shares for given payment
```typescript
export function estimateSharesFromPayment(
  paymentSui: number,
  currentQYes: number,
  currentQNo: number,
  outcomeToBuy: 0 | 1,
  liquidityParam: number
): number {
  // Uses binary search to find max quantity where cost <= payment
  // Includes 0.5% margin for JS float vs fixed-point differences
}
```

### 3.4 Portfolio Hook

#### File: `/Users/preyam/repo/Aletheia/frontend/src/hooks/usePortfolio.ts`

```typescript
export interface PortfolioPosition {
  _id?: string;
  trader: string;
  marketId: string;
  statement: string;
  category?: string;
  position: 'YES' | 'NO';             // Binary representation
  shares: number;
  avgEntryPrice: number;
  totalCost: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
  marketStatus: 'active' | 'closed' | 'resolved';
  lastUpdated: Date;
}

export function usePortfolio(address: string | null): UsePortfolioReturn {
  // Auto-refreshes every 5 seconds
  // Fetches from /api/portfolio?address={address}
  // Handles MIST to SUI conversion for legacy data
  // Returns positions, summary, loading state, error
}
```

---

## 4. END-TO-END TEST COVERAGE

### File: `/Users/preyam/repo/Aletheia/e2e/src/multi-outcome.e2e.test.ts`

#### Test Scenarios

**Test 1: Create 3-Outcome Market**
```typescript
const outcomes = ["Team A", "Team B", "Draw"];
const liquidityParam = 1_000_000;

// Calls lmsr_market::create_market with 3 outcomes
// Verifies MarketCreated event
// Extracts marketId
```

**Test 2: Buy Shares for Multiple Outcomes**
```typescript
// Buy 1M MIST of shares for:
// - Outcome 0 (Team A)
// - Outcome 1 (Team B)
// - Outcome 2 (Draw)

// Each buy:
// 1. Calls lmsr_market::buy_shares with outcome_index
// 2. Verifies SharesPurchased event
// 3. Extracts new_probability from event
```

**Test 3: Verify Probabilities**
```typescript
// Fetches market state
// Reads:
// - outcome_count: 3
// - outcomes: ["Team A", "Team B", "Draw"]
// - outcome_shares: VecMap of shares for each outcome
// Probabilities calculated from outcome_shares
```

**Test 4: Resolve to Specific Outcome**
```typescript
// Calls lmsr_market::resolve_market with winning_outcome
// Verifies MarketResolved event includes:
// - winning_outcome: index (0, 1, or 2)
// - winning_outcome_name: name of winner
```

**Test 5: Redeem Winnings**
```typescript
// For users who bought winning outcome:
// Calls lmsr_market::redeem
// Receives 1:1 payout for winning shares
```

**Test 6: Create 5-Outcome Market**
```typescript
const outcomes = ["$0-10", "$10-20", "$20-30", "$30-40", "$40+"];
// Similar flow as 3-outcome test
```

**Test 7: API Verification**
```typescript
// Calls GET /api/markets/{marketId}
// Verifies backend indexed market with:
// - statement
// - outcomeCount
// - outcomes array
// - trades
```

---

## 5. KEY DATA STRUCTURES & PATTERNS

### 5.1 Outcome Indexing

Throughout the system, outcomes are referenced by 0-based index:

**Binary Markets (2 outcomes):**
- 0 = "YES" (first outcome)
- 1 = "NO" (second outcome)

**Multi-Outcome Markets (N outcomes):**
- 0 to N-1: indices into outcomes array

**Mappings:**
```
Contract Layer:    outcome_index (0-N)
Database Layer:    outcomeIndex field in Trade
Frontend Layer:    selectedOutcome, probabilities[index]
Position Layer:    'YES'/'NO' (binary) OR outcome index
```

### 5.2 Probability Representation

**Contract Level:** basis points (0-10000)
```move
P = 10000 * (e^(q_i/b) / sum(e^(q_j/b)))
// Returns 0-10000
```

**Event Level:** basis points (0-10000)
```typescript
new_probability: 10000  // 100%
new_probability: 5000   // 50%
new_probability: 2500   // 25%
```

**Database Level:** basis points (0-10000)
```typescript
ProbabilitySnapshot {
  probabilityYes: 5000,  // For binary markets
  qYes: 0,               // Quantity of YES shares
  qNo: 0                 // Quantity of NO shares
}
```

**Frontend Level:** percentage (0-100) for display
```typescript
const probabilityPercentage = new_probability / 100;
// Display: "50.00%"
```

### 5.3 Cost Calculations

**Initial Market Cost**
```
C(0,0,...,0) = b * ln(N)
where N = number of outcomes
```

**Cost to Buy Shares**
```
ΔC = C(q_new) - C(q_old)
where:
  q_new = q_old + quantity for outcome_i
  C(q) = b * ln(sum(e^(q_j/b)))
```

**Fee Calculation**
```
fee = 0.3% of cost (or amount transferred to treasury)
```

### 5.4 Position & Share Tracking

**Contract Level:**
```move
// Market-wide tracking
outcome_shares: VecMap<u64, u64>  // outcome_index -> total shares

// Per-user tracking
user_positions: Table<address, VecMap<u64, u64>>
// address -> (outcome_index -> user_shares)
```

**Database Level:**
```typescript
// Trade records
Trade {
  marketId: string;
  trader: string;
  outcomeIndex: number;      // 0 to N-1
  quantity: number;
  cost: number;
  isSell: boolean;
}

// Position aggregates
Position {
  trader: string;
  marketId: string;
  position: 'YES' | 'NO';    // Binary representation
  shares: number;
  totalCost: number;
}
```

---

## 6. END-TO-END FLOW

### Market Creation Flow

```
1. Frontend: User inputs
   ├─ Statement (question)
   ├─ Outcomes array (2-10)
   ├─ Close time (when trading stops)
   ├─ Resolve time (when market can be resolved)
   ├─ Liquidity parameter (b)
   └─ Initial funding (SUI)

2. Frontend: Validation
   ├─ Minimum 2 outcomes
   ├─ Liquidity parameter >= 1,000,000 MIST
   ├─ Initial funding >= b * ln(N)
   └─ Resolve time > Close time

3. Frontend: Transaction
   └─ Call lmsr_market::create_market with all parameters

4. Contract: Execution
   ├─ Initialize outcome_shares: VecMap[0..N-1] = 0
   ├─ Initialize user_positions: Table<address, VecMap>
   ├─ Calculate initial_cost = b * ln(N)
   ├─ Validate funding >= initial_cost
   ├─ Store funding in market.balance
   └─ Emit MarketCreated event

5. Blockchain: Event Indexing
   └─ Emit MarketCreated with outcomes[]

6. Backend: Event Handler
   ├─ Receive MarketCreated event
   ├─ Extract market_id, statement, outcomes, outcome_count
   ├─ Fetch market object from Sui
   ├─ Determine marketType (binary vs multi-outcome)
   ├─ Save to MongoDB
   ├─ Create initial ProbabilitySnapshot (50/50 for binary)
   └─ Broadcast via WebSocket

7. Frontend: Market List Display
   ├─ Poll /api/markets endpoint
   ├─ Display market with outcomes
   └─ Show probabilities for each outcome
```

### Trading Flow

```
1. Frontend: User selects
   ├─ Outcome (index 0 to N-1)
   ├─ Action (buy/sell)
   └─ Amount

2. Frontend: Calculation
   ├─ If buy: estimate shares = f(paymentSUI, outcome_index)
   ├─ If sell: use user_shares[outcome_index]
   └─ Add fee buffer (1%)

3. Frontend: Transaction
   └─ Call lmsr_market::buy_shares or sell_shares

4. Contract: Buy Flow
   ├─ Validate: outcome_index < outcome_count
   ├─ Validate: market not closed/resolved
   ├─ Estimate shares from payment amount
   ├─ Calculate cost: C(q_new) - C(q_old)
   ├─ Extract fee (0.3%)
   ├─ Update outcome_shares[outcome_index] += quantity
   ├─ Update user_positions[buyer][outcome_index] += quantity
   ├─ Calculate new probability: e^(q_i/b) / sum(e^(q_j/b))
   └─ Emit SharesPurchased event

5. Contract: Sell Flow
   ├─ Validate: user has shares of outcome_index
   ├─ Calculate refund: C(q_old) - C(q_new)
   ├─ Extract fee
   ├─ Update outcome_shares[outcome_index] -= quantity
   ├─ Update user_positions[seller][outcome_index] -= quantity
   ├─ Calculate new probability
   └─ Emit SharesSold event

6. Backend: Event Handler
   ├─ Receive SharesPurchased/SharesSold
   ├─ Create Trade record with:
   │  ├─ marketId
   │  ├─ trader (buyer/seller)
   │  ├─ outcomeIndex (0 to N-1)
   │  ├─ quantity
   │  ├─ cost/refund
   │  └─ isSell flag
   ├─ Update/Create Position:
   │  ├─ Aggregate trades by marketId and outcomeIndex
   │  ├─ Calculate shares, totalCost, avgEntryPrice
   │  └─ Store in MongoDB
   ├─ Update analytics
   ├─ Create ProbabilitySnapshot
   └─ Broadcast via WebSocket

7. Frontend: Portfolio Update
   ├─ Poll /api/portfolio?address=
   ├─ Receive updated positions
   ├─ Calculate P/L based on current probabilities
   └─ Update UI
```

### Resolution Flow

```
1. After Resolve Time
   └─ Oracle authority calls lmsr_market::resolve_market

2. Contract: Resolution
   ├─ Validate: caller has OracleCapability
   ├─ Validate: ctx.epoch_timestamp_ms() >= resolve_time
   ├─ Set market.is_resolved = true
   ├─ Set market.winning_outcome = Some(outcome_index)
   ├─ Calculate final probability
   └─ Emit MarketResolved event

3. Backend: Event Handler
   ├─ Update Market:
   │  ├─ isResolved: true
   │  ├─ winningOutcomeIndex: outcome_index
   │  └─ finalProbability: basis_points
   └─ Broadcast via WebSocket

4. Frontend: Redemption
   ├─ Check if user has shares of winning outcome
   ├─ If yes, show "Redeem" button
   └─ User clicks to redeem

5. User: Redemption Transaction
   └─ Call lmsr_market::redeem

6. Contract: Redemption
   ├─ Validate: market.is_resolved
   ├─ Validate: user has shares of winning_outcome
   ├─ Get shares_to_redeem = user_positions[user][winning_outcome]
   ├─ Payout = shares_to_redeem * 1 (1:1 ratio)
   ├─ Transfer SUI to user
   └─ Clear user_positions[user]

7. Winners Receive Payout
   └─ Users who bought winning outcome get SUI
```

---

## 7. CRITICAL IMPLEMENTATION DETAILS

### 7.1 Binary Market Compatibility

The system maintains backward compatibility with binary-only code:

**Position Storage:**
- Positions always stored with `position: 'YES' | 'NO'` field
- For binary markets (outcome_count == 2):
  - outcome_index 0 → position: 'YES'
  - outcome_index 1 → position: 'NO'

**Probability Calculation:**
```typescript
// For binary markets only
if (outcomeIndex === 0) {
  // outcome 0 is YES
  probabilityYes = newProbability;
} else if (outcomeIndex === 1) {
  // outcome 1 is NO, invert probability
  probabilityYes = 10000 - newProbability;
}
```

### 7.2 Multi-Outcome Specific Handling

**Outcome Names in Events:**
- All SharesPurchased/SharesSold events include outcome_index
- Event handlers fetch market to get outcome name from outcomes[]
- Used for WebSocket broadcasts: "User bought Team A"

**Probability Display:**
```typescript
// For N outcomes, display probability for each
const getOutcomeName = (index: number) => market.outcomes[index];
const getOutcomeProbability = (index: number) => probabilities[index];

market.outcomes.map((name, index) => (
  <OutcomeCard
    name={name}
    probability={probabilities[index]}
    selected={selectedOutcome === index}
  />
))
```

### 7.3 Minimum Funding Validation

**Frontend:**
```typescript
const minCostMist = b * Math.ln(outcomeCount);
const minCostSui = minCostMist / 1_000_000_000;
// Validate: initialFunding >= minCostSui
```

**Contract:**
```move
let initial_cost = calculate_initial_cost(liquidity_param, outcome_count);
assert!(funding_amount >= initial_cost, EInsufficientFunding);
```

### 7.4 Fee Structure

**Fee Rate:** 0.3% on all trades (buy and sell)

**Contract Calculation:**
```move
let fee = protocol_treasury::calculate_fee(actual_cost);
// Collected by protocol_treasury module
```

**Frontend Estimation:**
```typescript
const totalWithFee = Math.floor(paymentMist * 1.01);  // 1% buffer
```

---

## 8. SCALABILITY & LIMITATIONS

### Current Constraints

1. **Outcome Count:** 2-10 outcomes per market
   - Limited by VecMap performance in Move
   - Can be extended in future versions

2. **Share Precision:** MIST (10^-9 SUI)
   - Minimum trade: 1,000,000 MIST (0.001 SUI)
   - Maximum liquidity param: 10,000 SUI

3. **Database Indexing:**
   - Trades indexed by (marketId, timestamp)
   - Positions indexed by (trader, marketId)
   - Efficient for typical queries

### Performance Characteristics

**Contract Operations:**
- Buy/Sell: O(N) where N = outcome count
- Probability calculation: O(N)
- Market creation: O(N)

**Backend Processing:**
- Trade indexing: O(1) for event handler
- Position aggregation: O(trades) on first fetch, cached after
- Portfolio fetch: O(positions) ~100-1000ms

**Frontend:**
- Probability updates: Real-time via WebSocket
- Portfolio refresh: 5-second poll interval
- UI rendering: Responsive for N outcomes up to 10

---

## 9. TESTING & VALIDATION

### E2E Test Coverage

- 3-outcome market creation ✓
- 5-outcome market creation ✓
- Buy shares for each outcome ✓
- Probability calculations ✓
- Market resolution ✓
- Redemption flow ✓
- API verification ✓

### Unit Test Patterns

**LMSR Calculations:**
```typescript
// Test: calculateLMSRCost
// Input: qYes=0, qNo=0, b=1000000
// Expected: b * ln(2) ≈ 0.693000000

// Test: calculateBuyCost
// Input: buying 1000 shares of YES, qYes=0, qNo=0
// Expected: cost to move from (0,0) to (1000,0)
```

---

## 10. DEPLOYMENT CHECKLIST

- [ ] Deploy Move contract with all modules
- [ ] Set PACKAGE_ID environment variable
- [ ] Create Treasury and Oracle capabilities
- [ ] Start EventIndexer service
- [ ] Configure WebSocket service
- [ ] Deploy backend API server
- [ ] Set up MongoDB collections
- [ ] Deploy frontend application
- [ ] Configure environment variables:
  - `NEXT_PUBLIC_PACKAGE_ID`
  - `NEXT_PUBLIC_ORACLE_ADDRESS`
  - `NEXT_PUBLIC_TREASURY_ID`
  - `NEXT_PUBLIC_API_URL`
- [ ] Run E2E tests

---

## 11. FILE STRUCTURE SUMMARY

### Smart Contracts
```
contracts/sources/
├── lmsr_market.move          # Core LMSR implementation
├── protocol_treasury.move    # Fee collection
└── oracle.move               # Oracle capability
```

### Backend
```
backend/src/
├── models/
│  ├── Market.ts              # Market schema (multi-outcome fields)
│  ├── Trade.ts               # Trade schema (outcomeIndex)
│  ├── Position.ts            # Position schema
│  └── ProbabilitySnapshot.ts
├── services/
│  ├── eventHandlers.ts       # Event processing
│  ├── EventIndexer.ts        # Event subscription
│  └── analyticsService.ts    # Analytics
└── routes/
   ├── portfolio.ts           # Position aggregation
   ├── sealedMarkets.ts       # Private markets
   └── analytics.ts           # Statistics
```

### Frontend
```
frontend/src/
├── components/
│  ├── MultiOutcomeMarketForm.tsx      # Create market
│  ├── MultiOutcomeTradingPanel.tsx    # Buy/sell
│  ├── LMSRMarketCard.tsx              # Market display
│  └── LMSRCreateMarketForm.tsx        # Alternative create form
├── hooks/
│  ├── usePortfolio.ts        # Position data
│  └── useLMSRMarkets.ts      # Market data
└── lib/
   ├── lmsr.ts               # LMSR calculations
   ├── fees.ts               # Fee handling
   └── privacy.ts            # Privacy modes
```

### E2E Tests
```
e2e/src/
├── multi-outcome.e2e.test.ts           # Multi-outcome test suite
├── utils/
│  ├── test-helpers.ts
│  ├── market-helpers.ts
│  └── api-helpers.ts
└── ...other test files
```

---

## 12. KEY TAKEAWAYS

1. **Unified LMSR Implementation:** Single contract handles 2-10 outcome markets seamlessly
2. **Outcome Indexing:** 0-based indexing throughout the stack (0 to N-1)
3. **Backward Compatibility:** Binary markets work with same code path, special handling where needed
4. **Probability Model:** LMSR ensures calibrated probabilities based on share distribution
5. **Event-Driven Architecture:** All state changes flow through blockchain events to backend
6. **Real-Time Updates:** WebSocket broadcasts keep frontend synchronized
7. **Fee Model:** 0.3% fee on all trades collected through protocol treasury
8. **Position Tracking:** Aggregated from trades by market and outcome
9. **Portfolio P/L:** Calculated in real-time from current probabilities
10. **Sealed Markets:** Privacy features available for sensitive markets

This architecture provides a robust, scalable prediction market platform supporting both binary and multi-outcome markets with full auditing, analytics, and privacy features.
