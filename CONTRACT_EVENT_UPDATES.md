# Contract Event Updates to Match Indexer Handlers

This document summarizes the changes made to contract events to ensure they match what the indexer handlers expect.

## Changes Made

### 1. `MarketCreated` Event (`lmsr_market.move`)

**Added Field:**

- `initial_funding: u64` - Initial funding amount provided when creating the market

**Reason:** The indexer handler (`handleMarketCreatedEvents`) expects `initial_funding` in the event (line 16, 86, 112 of `eventHandlers.ts`), but the contract was only emitting `max_loss`. The handler uses `initial_funding` to populate the `initialFunding` field in the Market model.

**Contract Changes:**

- Added `initial_funding: u64` to `MarketCreated` struct
- Updated `create_market` function to emit `initial_funding: funding_amount` in the event

**Location:** `contracts/sources/lmsr_market.move:69-76, 175-182`

---

### 2. `EarlyResolutionCompleted` Event (`early_resolution.move`)

**Added Field:**

- `outcome: bool` - Boolean outcome for binary markets (true = YES/outcome 0, false = NO/outcome 1)

**Reason:** The indexer handler (`handleEarlyResolutionCompletedEvents`) expects `outcome: boolean` in the event (line 551-557 of `eventHandlers.ts`), but the contract was only emitting `winning_outcome: u64`. The handler uses `outcome` to update the market's `outcome` field (line 635).

**Contract Changes:**

- Added `outcome: bool` to `EarlyResolutionCompleted` struct
- Updated `resolve_early` function to compute `outcome` from `winning_outcome` for binary markets:
  - For binary markets (outcome_count == 2): `outcome = (winning_outcome == 0)` (0 = YES = true, 1 = NO = false)
  - For multi-outcome markets: `outcome = false` (not applicable)

**Location:** `contracts/sources/early_resolution.move:44-62, 64-71`

---

## Events That Already Match

The following events already match between contracts and handlers:

✅ **SharesPurchased** - All fields match
✅ **SharesSold** - All fields match  
✅ **MarketResolved** - All fields match
✅ **SealedMarketCreated** - All fields match
✅ **SealedTradeExecuted** - All fields match
✅ **SealedMarketResolved** - All fields match
✅ **EarlyResolutionRequested** - All fields match
✅ **CommentPosted** - All fields match
✅ **CommentUpvoted** - All fields match
✅ **CommentPurchased** - All fields match
✅ **CommentDeleted** - All fields match

---

## Notes

1. **qYes/qNo Extraction**: The handler has TODOs about extracting `qYes` and `qNo` from `outcome_shares` VecMap (lines 374-375 of `eventHandlers.ts`). This data is fetched from the market object, not from events, so no contract changes are needed. The handler should be updated to properly extract these values from the market object's `outcome_shares` field.

2. **Probability Snapshots**: The handler for `SealedTradeExecuted` uses incorrect field name `probability` instead of `probabilityYes` when creating ProbabilitySnapshot (line 1035). This is a handler bug, not a contract issue.

3. **Multi-outcome Support**: The `outcome: bool` field in `EarlyResolutionCompleted` is only meaningful for binary markets. For multi-outcome markets, `winning_outcome: u64` should be used instead.

---

## Testing Recommendations

1. Test that `MarketCreated` events include `initial_funding` and the handler correctly saves it
2. Test that `EarlyResolutionCompleted` events include `outcome` for binary markets
3. Verify that the handler correctly processes both `outcome` (boolean) and `winning_outcome` (u64) fields
4. Test early resolution for both binary and multi-outcome markets
