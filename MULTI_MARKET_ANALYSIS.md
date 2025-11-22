# Comprehensive Multi-Market Setup Analysis - Aletheia

## Executive Summary

The Aletheia prediction market platform implements a unified multi-market system supporting both binary (YES/NO) and multi-outcome (N outcomes where N can be 3-10) markets. The architecture uses LMSR (Logarithmic Market Scoring Rule) for automated market making and is built on the Sui blockchain with a full backend/oracle/frontend stack.

---

## 1. BACKEND IMPLEMENTATION

### 1.1 Market Data Model

**File:** `/Users/preyam/repo/Aletheia/backend/src/models/Market.ts`

**Key Fields for Multi-Outcome:**
```typescript
marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
outcomes?: string[];                           // List of outcome options
outcomeCount?: number;                         // Number of outcomes
winningOutcomeIndex?: number;                  // Index of winning outcome (0-based)
```

**Full Market Schema:**
- **Core Fields:** marketId, statement, creator, createdAt, closeTime, resolveTime
- **LMSR Fields:** liquidityParam, initialFunding, isResolved, finalProbability
- **Multi-Outcome Fields:** marketType, outcomes (array), outcomeCount, winningOutcomeIndex
- **Privacy Fields:** privacyMode, sealEnabled, nautilusEnabled, keyServers, publicKeys
- **State Fields:** outcome (binary), qYes, qNo, currentProbability, totalVolume
- **Nested:** trades (array), positions (array), totalFeesPaid

### 1.2 API Routes for Multi-Market Operations

**File:** `/Users/preyam/repo/Aletheia/backend/src/routes/markets.ts`

**Key Endpoints:**

1. **GET /api/markets** - Get all markets (with optional category filter)
   - Returns markets with full schema including multi-outcome fields
   - Supports filtering by category

2. **GET /api/markets/:marketId** - Get specific market
   - Returns complete market object with outcomes array

3. **GET /api/markets/:marketId/trades** - Get market trades
   - Includes outcomeIndex for each trade (allows tracking which outcome was traded)
   - Useful for multi-outcome markets to see trade distribution

4. **GET /api/markets/:marketId/probability** - Get probability history
   - Returns ProbabilitySnapshot objects with timestamp
   - For binary: tracks YES/NO probabilities
   - For multi-outcome: event-driven probability updates

5. **GET /api/markets/discover/trending** - Trending markets
   - Uses volume and trade count aggregation by marketId
   - Works for both binary and multi-outcome

6. **GET /api/markets/discover/hot** - Hot markets
   - Calculates hotScore based on: totalVolume, tradeCount, uniqueTraders
   - Agnostic to market type

7. **POST /api/markets/:marketId/early-resolution** - Request early resolution
   - Creates EarlyResolution document for voting

### 1.3 Event Handlers & Indexing

**File:** `/Users/preyam/repo/Aletheia/backend/src/services/eventHandlers.ts`

#### Market Creation Handler (`handleMarketCreatedEvents`)

**Process:**
1. Listens to `MarketCreated` events from smart contracts
2. Extracts event data:
   - market_id, statement, outcomes (array), outcome_count, liquidity_param, initial_funding
3. Detects market type:
   ```typescript
   if (parsedEvent.outcome_count > 2) {
     market.marketType = "multi-outcome";
   } else {
     market.marketType = "binary";
   }
   ```
4. Fetches full market object from blockchain
5. Saves to MongoDB with outcomes array and outcomeCount
6. Creates initial 50/50 ProbabilitySnapshot
7. Broadcasts via WebSocket

#### Shares Purchased Handler (`handleSharesPurchasedEvents`)

**Process:**
1. Creates Trade record with:
   - trader, marketId, outcomeIndex, quantity, cost, timestamp
   - isSell: false
2. Updates user Position:
   - For multi-outcome: position.position = outcome names (not YES/NO)
   - Creates/updates Position with shares, totalCost, avgEntryPrice
3. Creates ProbabilitySnapshot:
   - For binary: calculates probabilityYes based on outcome_index
   - For multi-outcome: stores event probability directly
4. Broadcasts via WebSocket with outcome name (from market.outcomes array)

#### Shares Sold Handler (`handleSharesSoldEvents`)

**Process:**
1. Similar to purchase but isSell: true
2. Updates Position by decreasing shares
3. Stores refund amount as cost in Trade
4. Creates ProbabilitySnapshot

#### Market Resolution Handler (`handleMarketResolvedEvents`)

**Process:**
1. Updates market document:
   ```typescript
   const market = await Market.findOneAndUpdate(
     { marketId: parsedEvent.market_id },
     {
       isResolved: true,
       winningOutcomeIndex: parsedEvent.winning_outcome,  // 0-based index
       finalProbability: parsedEvent.final_probability,   // basis points
     },
     { new: true }
   );
   ```
2. Broadcasts via WebSocket with:
   - winningOutcomeIndex (0-based)
   - winningOutcomeName (from event)

### 1.4 Data Flows

**Multi-Outcome Trade Flow:**
```
User trades → buy_shares(marketId, outcomeIndex, amount)
  ↓
SharesPurchased event emitted with outcomeIndex
  ↓
Backend handleSharesPurchasedEvents processes it
  ↓
Trade created with outcomeIndex
  ↓
Position updated with outcomeIndex
  ↓
Probability snapshot created
  ↓
WebSocket broadcast to UI with outcome name
```

**Resolution Flow:**
```
Oracle calls resolve_market(marketId, winningOutcomeIndex)
  ↓
MarketResolved event emitted
  ↓
Backend updates Market.winningOutcomeIndex
  ↓
WebSocket broadcasts resolution
```

---

## 2. FRONTEND COMPONENTS

### 2.1 Multi-Outcome Market Form

**File:** `/Users/preyam/repo/Aletheia/frontend/src/components/MultiOutcomeMarketForm.tsx`

**Features:**
- **Outcome Management:**
  - Add/remove outcomes (2-10 outcomes allowed)
  - Dynamic outcome fields with validation
  
- **LMSR Calculations:**
  - Liquidity Parameter (b) in MIST (minimum 1,000,000 MIST = 0.001 SUI)
  - Initial Funding calculation:
    ```
    Minimum Cost = b * ln(N) where N = outcome_count
    ln(2)=0.693, ln(3)=1.099, ln(4)=1.386, ... ln(10)=2.303
    ```

- **Market Parameters:**
  - Statement (market question)
  - Close Time (when trading stops)
  - Resolve Time (when market can be resolved)
  - Evidence/Rules (Walrus CID)

- **Validation:**
  - Minimum 2 outcomes required
  - Liquidity parameter >= 1,000,000 MIST
  - Initial funding >= calculated minimum
  - Resolve time > Close time

- **Contract Call:**
  ```typescript
  tx.moveCall({
    target: `${MULTI_OUTCOME_PACKAGE_ID}::lmsr_market::create_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.vector('string', filledOutcomes),
      tx.pure.u64(closeTimeMs),
      tx.pure.u64(resolveTimeMs),
      tx.pure.string(evidence),
      tx.pure.u64(parseInt(liquidityParam)),
      tx.pure.string("general"),  // category
      fundingCoin,
    ],
  });
  ```

### 2.2 Multi-Outcome Market Card

**File:** `/Users/preyam/repo/Aletheia/frontend/src/components/MultiOutcomeMarketCard.tsx`

**Display Features:**
- **Header:**
  - Target icon + "N Outcomes" badge
  - Market status (Open/Closed/Resolved)
  - Resolved badge (if applicable)

- **Outcomes Display:**
  - List of outcome names with color-coded indicators
  - Progress bars showing current probability
  - Probability as percentage (prob/100)
  - Winner indicator (checkmark + "Resolved" styling)

- **Footer:**
  - Time remaining (formatted as "Xd Yh" or "Yh Zm")
  - Creator address (first 6 + last 4 characters)

- **Probability Calculation:**
  - Probabilities passed as array of numbers (0-10000 basis points)
  - Each outcome gets mapped to probabilities[index]

### 2.3 Multi-Outcome Trading Panel

**File:** `/Users/preyam/repo/Aletheia/frontend/src/components/MultiOutcomeTradingPanel.tsx`

**Features:**
- **Buy/Sell Toggle:**
  - Buy: User specifies SUI amount
  - Sell: User specifies share quantity
  - Sell button disabled if user has no positions

- **Outcome Selection:**
  - Grid of outcome buttons with color coding
  - Shows probability and user's shares for each outcome
  - Disabled sell options if no shares owned

- **Trade Execution:**
  ```typescript
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::buy_shares`,
    arguments: [
      tx.object(market.marketId),
      tx.object(treasuryId),
      tx.pure.u64(selectedOutcome),  // outcome index
      tx.pure.u64(paymentMist),      // amount in MIST
      paymentCoin,
    ],
  });
  ```

- **Position Display:**
  - Shows user's shares for each outcome
  - Updates after successful trade with 2-second refresh delay

- **Error Handling:**
  - Market closed/resolved: shows alert, disables trading
  - Insufficient shares for sell: validates against userShares[outcomeIndex]
  - Payment validation: checks for sufficient funds

### 2.4 Portfolio Hook

**File:** `/Users/preyam/repo/Aletheia/frontend/src/hooks/usePortfolio.ts`

**Position Tracking:**
```typescript
interface PortfolioPosition {
  trader: string;
  marketId: string;
  statement: string;
  category?: string;
  position: 'YES' | 'NO';           // Note: still YES/NO for binary
  shares: number;
  avgEntryPrice: number;
  totalCost: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
  marketStatus: 'active' | 'closed' | 'resolved';
  lastUpdated: Date;
}
```

**Data Flow:**
- Auto-refreshes portfolio every 5 seconds
- Pulls from `/api/portfolio?address={userAddress}`
- Aggregates positions and summary statistics

---

## 3. SMART CONTRACTS

### 3.1 LMSR Market Contract

**File:** `/Users/preyam/repo/Aletheia/contracts/sources/lmsr_market.move`

**Market Structure:**
```move
public struct LMSRMarket has key {
    id: UID,
    statement: String,
    outcomes: vector<String>,           // ["Option 1", "Option 2", ...]
    outcome_count: u64,                 // 2-10
    creator: address,
    created_at: u64,
    close_time: u64,
    resolve_time: u64,
    walrus_cid: String,
    
    // LMSR Parameters
    liquidity_param: u64,               // 'b' parameter
    outcome_shares: VecMap<u64, u64>,  // outcome_index -> total_shares_sold
    
    // User Positions
    user_positions: Table<address, VecMap<u64, u64>>, // user -> (outcome_index -> shares)
    
    // Financial State
    balance: Balance<SUI>,
    initial_cost: u64,
    total_fees_paid: u64,
    
    // Resolution
    is_resolved: bool,
    winning_outcome: Option<u64>,       // Index of winning outcome
}
```

### 3.2 LMSR Formula Implementation

**Initial Cost:**
```move
fun calculate_initial_cost(b_mist: u64, n: u64): u64 {
    // C(0,0,...,0) = b * ln(N)
    let cost_fixed = math::fp_mul(b_fixed, ln_n);
}
```

**Cost to Buy Shares:**
```move
fun calculate_lmsr_cost(market: &LMSRMarket): u64 {
    // C(q) = b * ln(sum(e^(q_i/b)))
    // where q_i are the outcome shares
}
```

**Probability Calculation:**
```move
fun calculate_probability(market: &LMSRMarket, outcome_index: u64): u64 {
    // P(i) = e^(q_i/b) / sum(e^(q_j/b))
    // Returns as basis points (0-10000)
}
```

### 3.3 Key Functions

#### create_market
- **Parameters:**
  - statement: String
  - outcomes: vector<String> (2-10 items)
  - close_time: u64 (milliseconds)
  - resolve_time: u64 (milliseconds)
  - walrus_cid: String (evidence identifier)
  - liquidity_param: u64 (MIST)
  - initial_funding: Coin<SUI>

- **Validation:**
  - outcome_count >= 2 && outcome_count <= 10
  - liquidity_param >= MIN_LIQUIDITY_PARAM (1M MIST)
  - funding_amount >= initial_cost

- **Events:**
  - Emits MarketCreated with all market details

#### buy_shares
- **Parameters:**
  - market: &mut LMSRMarket
  - outcome_index: u64
  - payment_amount: u64 (MIST - amount user wants to spend)
  - payment: Coin<SUI>

- **Process:**
  1. Validates market is open and not resolved
  2. Validates outcome_index < outcome_count
  3. Estimates shares via binary search: how many shares can be bought for payment_amount?
  4. Calculates LMSR cost for estimated shares
  5. Calculates fee (0.3%)
  6. Updates outcome_shares[outcome_index]
  7. Updates user_positions[buyer][outcome_index]
  8. Refunds excess payment

- **Events:**
  - Emits SharesPurchased with quantity, cost, fee, new_probability

#### sell_shares
- **Parameters:**
  - outcome_index: u64
  - quantity: u64 (shares to sell)

- **Process:**
  1. Validates seller has position
  2. Calculates LMSR refund amount
  3. Updates outcome_shares and user_positions
  4. Transfers refund to seller
  5. Collects fee to treasury

- **Events:**
  - Emits SharesSold with refund amount, fee, new_probability

#### resolve_market
- **Parameters:**
  - winning_outcome: u64 (0-based index)
  - oracle_cap: &OracleCapability

- **Process:**
  1. Verifies oracle capability
  2. Validates resolve_time has passed
  3. Sets is_resolved = true
  4. Stores winning_outcome as Option::Some(index)

- **Events:**
  - Emits MarketResolved with winning_outcome and winning_outcome_name

#### redeem
- **Parameters:** None (caller redeems their own winnings)

- **Process:**
  1. Verifies market is resolved
  2. Checks user has shares in winning outcome
  3. Pays out 1:1 (shares_owned * 1 SUI per share)
  4. Clears user position

### 3.4 Binary Market Convenience Functions

For binary markets (outcome_count == 2):
- `create_binary_market()` - pre-sets outcomes as ["YES", "NO"]
- `buy_yes()` / `buy_no()` - buy outcome 0 or 1
- `sell_yes()` / `sell_no()` - sell outcome 0 or 1
- `resolve_binary_market(bool)` - resolve with boolean outcome

### 3.5 Test Coverage

**File:** `/Users/preyam/repo/Aletheia/contracts/tests/multi_outcome_tests.move`

Tests cover:
- Market creation with various outcome counts
- Share buying/selling for different outcomes
- Probability calculations
- Market resolution
- Position tracking

---

## 4. ORACLE & EVENT HANDLERS

### 4.1 Auto-Resolution Handler

**File:** `/Users/preyam/repo/Aletheia/oracle/src/autoResolutionHandler.ts`

**Functionality:**
- Polls for markets ready to be resolved (resolve_time has passed)
- Calls `request_resolution()` on market contract
- Tracks processed markets to avoid duplicate requests
- Includes retry logic (12 retries over 60 seconds) to handle blockchain timestamp lag

**Process:**
```
1. Query MarketCreated events
2. For each market:
   - Check if already processed
   - Fetch market object state
   - Check if resolved already
   - Check if resolve_time passed
   - Call request_resolution() on-chain
3. Schedule next poll (30 second interval by default)
```

### 4.2 Oracle Integration

**File:** `/Users/preyam/repo/Aletheia/oracle/src/index.ts`

**Key Services:**
- **AutoResolutionHandler:** Handles time-based resolution
- **AIOracle:** Uses AI (OpenAI) to resolve markets based on statement
- **EarlyResolutionHandler:** Handles early resolution requests with voting
- **MultiOracleService:** Aggregates multiple oracle resolutions (consensus-based)

### 4.3 Event Listener

**File:** `/Users/preyam/repo/Aletheia/oracle/src/eventListener.ts`

Listens for:
- `MarketCreated` - triggers processing
- `SharesPurchased` - updates market state tracking
- `ResolutionRequested` - triggers oracle resolution workflow
- `EarlyResolutionRequested` - triggers voting process

### 4.4 Market Resolved Handler

**File:** `/Users/preyam/repo/Aletheia/oracle/src/marketResolvedHandler.ts`

- Listens to `MarketResolved` events from oracles
- Updates backend market status via API
- Broadcasts resolution notifications

---

## 5. E2E TEST COVERAGE

### 5.1 Multi-Outcome Market E2E Tests

**File:** `/Users/preyam/repo/Aletheia/e2e/src/multi-outcome.e2e.test.ts`

**Test Scenarios:**

1. **Create 3-Outcome Market**
   - Creates market with outcomes: ["Team A", "Team B", "Draw"]
   - Verifies MarketCreated event
   - Extracts and validates market ID

2. **Buy Shares for Different Outcomes**
   - Buys shares for outcome 0 (Team A)
   - Buys shares for outcome 1 (Team B)
   - Buys shares for outcome 2 (Draw)
   - Verifies SharesPurchased events with correct outcome_index

3. **Verify Probabilities**
   - Fetches market state
   - Extracts outcome_count and outcomes
   - Validates probability calculations

4. **Resolve Market**
   - Calls resolve_market() with winning_outcome index
   - Verifies MarketResolved event
   - Confirms market is resolved

5. **Redeem Winnings**
   - User redeems shares for winning outcome
   - Verifies 1:1 payout
   - Validates balance changes

6. **Create 5-Outcome Market**
   - Similar process for 5 outcomes
   - Tests with price prediction format: ["$0-10", "$10-20", "$20-30", "$30-40", "$40+"]

7. **API Verification**
   - Verifies markets appear in backend API
   - Checks outcome_count field
   - Validates trade history includes outcome indices

**Key Helper Functions:**
- `extractMarketId()` - gets market ID from transaction events
- `getMarketState()` - fetches current market object
- `waitForIndexing()` - waits for backend event indexer to process
- `getMarketFromAPI()` - fetches market from backend
- `getMarketTradesFromAPI()` - fetches trade history

### 5.2 Other Relevant Test Files

- `portfolio-validation.e2e.test.ts` - validates position tracking across multi-outcome markets
- `multi-outcome.e2e.test.ts` - comprehensive multi-outcome testing

---

## 6. DATA FLOW DIAGRAMS

### 6.1 Multi-Outcome Market Creation

```
Frontend (MultiOutcomeMarketForm)
  ↓ 
  User fills: statement, outcomes[], liquidityParam, initialFunding, dates
  ↓
  Calculates: minFunding = b * ln(outcome_count)
  ↓
  Creates transaction: create_market(outcomes=[...])
  ↓
Sui Blockchain
  ↓
  LMSRMarket created with:
  - outcomes: vector<String>
  - outcome_count: u64
  - outcome_shares: VecMap<u64, u64> (all zeros initially)
  ↓
  Emits: MarketCreated event
  ↓
Backend Event Indexer
  ↓
  Receives MarketCreated event
  ↓
  Creates Market document with:
  - outcomes: string[]
  - outcomeCount: number
  - marketType: "multi-outcome"
  ↓
  Saves to MongoDB
  ↓
  Broadcasts via WebSocket
  ↓
Frontend (MarketList)
  ↓
  Displays MultiOutcomeMarketCard
```

### 6.2 Multi-Outcome Trading

```
Frontend (MultiOutcomeTradingPanel)
  ↓
  User selects outcome index, enters amount
  ↓
  Creates transaction: buy_shares(outcome_index, amount)
  ↓
Sui Blockchain
  ↓
  LMSRMarket.buy_shares():
  - Validates outcome_index < outcome_count
  - Estimates shares via binary search
  - Calculates cost = C(q+shares) - C(q)
  - Updates outcome_shares[outcome_index] += shares
  - Updates user_positions[buyer][outcome_index] += shares
  ↓
  Emits: SharesPurchased(outcome_index, quantity, cost, new_probability)
  ↓
Backend Event Indexer (handleSharesPurchasedEvents)
  ↓
  Creates Trade with outcomeIndex
  ↓
  Updates/Creates Position for user
  ↓
  Creates ProbabilitySnapshot
  ↓
  Broadcasts via WebSocket with outcome name
  ↓
Frontend
  ↓
  Updates portfolio, refreshes market card with new probability
```

### 6.3 Market Resolution

```
Oracle Service (autoResolutionHandler or AI oracle)
  ↓
  Detects market ready for resolution (resolve_time passed)
  ↓
  Determines winning outcome (outcome_index: 0-N)
  ↓
Sui Blockchain
  ↓
  LMSRMarket.resolve_market(winning_outcome):
  - Verifies oracle capability
  - Sets is_resolved = true
  - Stores winning_outcome = Option::Some(index)
  ↓
  Emits: MarketResolved(winning_outcome, winning_outcome_name, final_probability)
  ↓
Backend Event Indexer (handleMarketResolvedEvents)
  ↓
  Updates Market document:
  - isResolved: true
  - winningOutcomeIndex: outcome_index
  - finalProbability: value
  ↓
  Broadcasts via WebSocket: marketResolved event
  ↓
Frontend
  ↓
  Updates market card:
  - Shows resolved status
  - Highlights winning outcome
  - Disables further trading
  ↓
User can redeem if they own winning outcome shares
```

---

## 7. KEY IMPLEMENTATION DETAILS

### 7.1 Outcome Index Convention

- **0-based indexing** throughout the system
- outcomes[0], outcomes[1], ..., outcomes[N-1]
- winningOutcomeIndex is 0-based

### 7.2 Multi-Outcome Position Tracking

**Important:** Position tracking currently uses YES/NO for frontend display, but the backend stores outcomes as array of strings. This mapping needs consideration:
- Trade records store outcomeIndex (0-based)
- Position records store position as "YES" | "NO" (for binary compatibility)
- For multi-outcome markets: should consider evolving Position model to store outcome names/indices

### 7.3 Probability Representation

- **Storage:** Basis points (0-10000 scale)
- **Display:** Percentage (divide by 100)
- **LMSR Formula:** Uses fixed-point math with precision scaling

### 7.4 Liquidity Parameter (b)

- **Unit:** MIST (smallest SUI unit, 1 SUI = 1 billion MIST)
- **Range:** 1M to 10T MIST
- **Purpose:** Controls market depth and payoff scaling
- **Minimum Initial Funding:** C(0,0,...,0) = b * ln(N)

### 7.5 Fee Structure

- **Fee Rate:** 0.3% on all trades (buy and sell)
- **Collection:** Collected to ProtocolTreasury
- **Calculation:** 
  ```
  fee = cost * 0.003
  ```

---

## 8. STATE MANAGEMENT

### 8.1 Contract State

Market state in LMSR contract:
- outcome_shares: VecMap<u64, u64> - tracks total shares sold per outcome
- user_positions: Table<address, VecMap<u64, u64>> - tracks individual user positions
- balance: Balance<SUI> - available liquidity for redemptions
- is_resolved: bool - resolution status
- winning_outcome: Option<u64> - null if unresolved, Some(index) if resolved

### 8.2 Backend State

Market state in MongoDB:
- outcomes: string[] - list of outcome names
- outcomeCount: number - number of outcomes
- winningOutcomeIndex: number - index of winner (null if unresolved)
- isResolved: boolean - resolution flag
- Trade records with outcomeIndex for each trade
- Position records for user holdings

### 8.3 Frontend State

Component-level state:
- selectedOutcome: number | null
- shareAmount: string
- probabilities: number[] (basis points for each outcome)
- userShares: { [outcomeIndex: number]: number }
- market.outcomes: string[] (cached outcome names)

---

## 9. VALIDATION & ERROR HANDLING

### 9.1 Market Creation Validation

Backend checks:
```typescript
assert!(outcome_count >= 2 && outcome_count <= 10);
assert!(liquidity_param >= MIN_LIQUIDITY_PARAM);
assert!(funding_amount >= initial_cost);
```

Frontend checks:
- At least 2 outcomes filled
- Liquidity parameter minimum 1M MIST
- Initial funding >= calculated minimum (b * ln(N))
- Resolve time > Close time

### 9.2 Trade Validation

Backend checks:
```typescript
assert!(outcome_index < outcome_count);
assert!(market.close_time > now());
assert!(!market.is_resolved);
assert!(payment >= cost + fee);
assert!(quantity >= min_trade);
```

Frontend checks:
- Market is open and not resolved
- Valid outcome index selected
- Amount is positive
- Sufficient shares for sell operations

### 9.3 Resolution Validation

- Only oracle can call resolve_market
- require resolve_time has passed
- require market not already resolved
- require outcome_index < outcome_count

---

## 10. INTEGRATION POINTS

### 10.1 Frontend ↔ Backend

**APIs Used:**
- `/api/markets` - fetch all markets
- `/api/markets/:marketId` - fetch specific market
- `/api/markets/:marketId/trades` - fetch trade history
- `/api/portfolio?address=<addr>` - fetch user portfolio
- `/api/analytics/*` - analytics endpoints
- WebSocket: market updates, trade broadcasts, resolution notifications

### 10.2 Backend ↔ Blockchain

**Events Monitored:**
- MarketCreated
- SharesPurchased
- SharesSold
- MarketResolved
- ResolutionRequested
- EarlyResolutionRequested

**Transactions Called:**
- create_market()
- buy_shares()
- sell_shares()
- resolve_market()
- redeem()

### 10.3 Oracle ↔ Blockchain

**Service Loop:**
1. Auto-resolution handler polls for market.resolve_time
2. Calls request_resolution() when ready
3. Oracle service determines winning outcome
4. Calls resolve_market(winning_outcome)

---

## 11. PERFORMANCE CONSIDERATIONS

### 11.1 Probability Calculation

- **Contract:** O(N) where N = outcome_count
  - Iterates through all outcomes to calculate sum(e^(q_i/b))
- **Complexity:** e^(q_i/b) uses fixed-point exp() calculation
- **Scaling:** Should handle up to 10 outcomes efficiently

### 11.2 Position Lookup

- **Frontend:** O(1) lookups via userShares map indexed by outcomeIndex
- **Backend:** Index on (trader, marketId, position) for efficient queries
- **Note:** Current position model uses "YES"/"NO" position field, not outcome indices

### 11.3 Event Processing

- **Batch Processing:** Events processed in batches via event indexer
- **Retry Logic:** Failed events don't block subsequent events
- **Polling Interval:** 30 second default for auto-resolution checks

---

## 12. KNOWN LIMITATIONS & CONSIDERATIONS

1. **Position Model:** Currently uses YES/NO for position field - should be updated to support arbitrary outcome names for multi-outcome markets

2. **Outcome Name Length:** Smart contract stores outcomes as vector<String> - no length restrictions enforced

3. **Probability Snapshots:** For multi-outcome, probability snapshots only store what's emitted in event, not full distribution

4. **WebSocket Broadcasting:** Broadcasts outcome names but relies on outcomes array being in sync

5. **Early Resolution:** Voting logic for early resolution not fully detailed in provided code

6. **Sealed Markets:** Parallel sealed_lmsr.move module exists for privacy, not fully analyzed here

---

## 13. TESTING STRATEGY

### Unit Tests
- LMSR formula calculations
- Probability computations
- Fee calculations

### Integration Tests
- Market creation with various outcome counts
- Trading workflows
- Position tracking
- Resolution and redemption

### E2E Tests
- Full workflow from market creation to resolution
- Multi-outcome specific scenarios
- API integration verification
- WebSocket event delivery

---

## Summary

The Aletheia platform implements a comprehensive multi-market system with:
- **Flexible market types** supporting 2-10 outcomes
- **Unified LMSR formula** for all markets
- **Complete event indexing** from blockchain to backend
- **Real-time WebSocket updates** for trades and resolutions
- **Portfolio tracking** across markets
- **Oracle integration** for automated resolution
- **Full E2E testing** coverage for multi-outcome scenarios

The architecture cleanly separates concerns between smart contracts (consensus and state), backend (indexing and API), and frontend (UI and user interaction), with robust event-driven data flow throughout.

