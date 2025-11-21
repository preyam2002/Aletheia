# Indexer Unused/Incomplete Code Analysis

This document identifies unused, incomplete, or not relevant code in the event indexer system.

## Files Analyzed

- `backend/src/services/EventIndexer.ts`
- `backend/src/services/eventHandlers.ts`
- `backend/src/services/cursorClient.ts`

---

## 1. Incomplete Implementation: `handleSharesPurchasedEvents`

**Location**: `backend/src/services/eventHandlers.ts:374-375`

**Issue**: Hardcoded qYes and qNo values with TODOs

```typescript
// For binary markets, store qYes and qNo for backward compatibility
const qYes = 0; // TODO: Extract from outcome_shares VecMap for outcome index 0
const qNo = 0; // TODO: Extract from outcome_shares VecMap for outcome index 1
```

**Impact**:

- Probability snapshots are saved with incorrect qYes/qNo values (always 0)
- This affects price history charts and probability tracking
- The `outcome_shares` field is available in `fields` but not being extracted

**Recommendation**: Extract qYes and qNo from the `outcome_shares` VecMap field in the market object.

---

## 2. Incomplete Implementation: `handleSharesSoldEvents`

**Location**: `backend/src/services/eventHandlers.ts:431-475`

**Issues**:

1. **Missing analytics updates**: No calls to `updateMarketStats()` or `updateUserStatsOnTrade()`
   - Compare with `handleSharesPurchasedEvents` which has both (lines 347-359)
2. **Missing probability snapshot creation**: No `ProbabilitySnapshot` is created for sell events
   - This means sell events don't update the probability history
3. **Missing WebSocket broadcasts**: No WebSocket updates for:
   - Trade activity (`broadcastTrade`)
   - Probability updates (`broadcastProbabilityUpdate`)
4. **Missing market object fetch**: Doesn't fetch current market state to get qYes/qNo values
   - Compare with `handleSharesPurchasedEvents` which fetches market object (lines 362-411)

**Impact**:

- Sell trades are not tracked in analytics
- Sell trades don't update probability history
- Frontend doesn't get real-time updates for sell events
- Missing data for charts and statistics

**Recommendation**: Mirror the implementation pattern from `handleSharesPurchasedEvents`.

---

## 3. Unused Parameter: `handleMarketResolvedEvents`

**Location**: `backend/src/services/eventHandlers.ts:477-518`

**Issue**: Function signature accepts `client: SuiClient` but it's never used

```typescript
export async function handleMarketResolvedEvents(
  events: SuiEvent[],
  _client: SuiClient // Note: prefixed with _ to indicate unused
): Promise<void>;
```

**Impact**:

- Inconsistent with other handlers that use the client
- Could be used to fetch additional market data if needed

**Recommendation**: Either remove the parameter or use it to fetch additional market state.

---

## 4. Incorrect Field Name: `handleSealedTradeExecutedEvents`

**Location**: `backend/src/services/eventHandlers.ts:989-993`

**Issue**: Uses incorrect field name when creating ProbabilitySnapshot

```typescript
const snapshot = new ProbabilitySnapshot({
  marketId: parsedEvent.market_id,
  probability: market.currentProbability, // ❌ Should be probabilityYes
  timestamp: new Date(parsedEvent.timestamp),
});
```

**Impact**:

- The ProbabilitySnapshot model requires `probabilityYes` (see `backend/src/models/ProbabilitySnapshot.ts:6`)
- This will cause a validation error or the field won't be saved
- Missing required fields `qYes` and `qNo`

**Recommendation**: Fix to use `probabilityYes` and add `qYes`/`qNo` fields.

---

## 5. Incomplete/Redundant: `handleEarlyResolutionCompletedEvents`

**Location**: `backend/src/services/eventHandlers.ts:596-629`

**Issues**:

1. **Incomplete finalProbability update**: Comment says MarketResolved will handle it, but this creates redundancy
2. **Missing WebSocket broadcast**: No broadcast for early resolution completion
3. **Incomplete outcome handling**: Only updates `outcome` boolean, not `winningOutcomeIndex`

**Impact**:

- Inconsistent market state updates
- Frontend may not get notified of early resolution completion
- Missing data for multi-outcome markets

**Recommendation**: Complete the implementation or consolidate with MarketResolved handler.

---

## 6. Unused Interface Field: `SharesSoldEvent.fee`

**Location**: `backend/src/services/eventHandlers.ts:29-37`

**Issue**: The `fee` field is defined in the interface but never used

```typescript
interface SharesSoldEvent {
  market_id: string;
  seller: string;
  outcome_index: number;
  quantity: number;
  refund: number;
  fee: number; // ❌ Defined but never used
  new_probability: number;
}
```

**Impact**:

- Dead code
- If fee tracking is needed in the future, it's not being captured

**Recommendation**: Either use it (e.g., track in Trade model or analytics) or remove it.

---

## 7. Inconsistent Logging Patterns

**Location**: Throughout `eventHandlers.ts`

**Issue**: Inconsistent loop patterns and logging:

- Some handlers use `for (let i = 0; i < events.length; i++)` with detailed per-event logging (e.g., `handleMarketCreatedEvents`, `handleSealedMarketCreatedEvents`)
- Others use `for (const event of events)` with minimal logging (e.g., `handleSharesPurchasedEvents`, `handleSharesSoldEvents`)

**Impact**:

- Inconsistent debugging experience
- Some events have better observability than others

**Recommendation**: Standardize on one pattern for consistency.

---

## 8. Unused Code: Empty Lines in `cursorClient.ts`

**Location**: `backend/src/services/cursorClient.ts:29-32`

**Issue**: Empty lines at end of file (minor)

**Impact**: None, just code cleanliness

---

## 9. Potential Issue: Missing Error Handling for Probability Snapshots

**Location**: `backend/src/services/eventHandlers.ts:378-384`

**Issue**: Probability snapshot creation in `handleSharesPurchasedEvents` is inside a try-catch that only catches market object fetch errors, not snapshot save errors

**Impact**: If snapshot save fails, it's silently ignored

**Recommendation**: Add explicit error handling for snapshot creation.

---

## 10. Missing Analytics for Sell Events

**Location**: `backend/src/services/eventHandlers.ts:431-475`

**Issue**: `handleSharesSoldEvents` doesn't call analytics functions, but sell events should be tracked:

- Total volume should include refunds
- User stats should track sell activity
- Market stats should track sell volume separately

**Impact**:

- Incomplete analytics data
- Sell volume not properly tracked
- User statistics missing sell trades

---

## Summary of Recommendations

### High Priority (Data Integrity Issues)

1. ✅ Fix `qYes`/`qNo` extraction in `handleSharesPurchasedEvents` (lines 374-375)
2. ✅ Complete `handleSharesSoldEvents` implementation (add analytics, snapshots, WebSocket)
3. ✅ Fix `probability` → `probabilityYes` in `handleSealedTradeExecutedEvents` (line 991)

### Medium Priority (Functionality Gaps)

4. ✅ Complete `handleEarlyResolutionCompletedEvents` or consolidate with MarketResolved
5. ✅ Add analytics tracking for sell events
6. ✅ Standardize logging patterns across all handlers

### Low Priority (Code Quality)

7. ✅ Remove unused `fee` field or use it
8. ✅ Remove unused `client` parameter or use it
9. ✅ Clean up empty lines in cursorClient.ts
10. ✅ Add explicit error handling for snapshot creation

---

## Code That IS Used and Relevant

All of the following are actively used and should be kept:

- ✅ `EventIndexer` class and all its methods
- ✅ `CursorClient` class (used for cursor persistence)
- ✅ All event handler functions (even if incomplete, they're called by EventIndexer)
- ✅ All event interfaces (used for type safety)
- ✅ WebSocket service integration
- ✅ Analytics service integration (where present)
- ✅ Market, Trade, Comment, ProbabilitySnapshot model interactions

---

## Testing Recommendations

1. Test that sell events create probability snapshots
2. Test that qYes/qNo values are correctly extracted and saved
3. Test that sealed trade events save snapshots with correct field names
4. Test that analytics are updated for both buy and sell events
5. Test WebSocket broadcasts for all event types
