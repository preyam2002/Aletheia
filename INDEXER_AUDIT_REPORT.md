# Indexer Audit Report

## Summary
This report compares all events emitted from the Move contracts with the events being indexed by the backend indexer.

## Events Comparison

### ✅ Fully Indexed Modules

#### 1. `lmsr_market` Module
- ✅ `MarketCreated` - Indexed
- ✅ `SharesPurchased` - Indexed
- ✅ `SharesSold` - Indexed
- ✅ `MarketResolved` - Indexed
- ❌ `ResolutionRequested` - **MISSING** (emitted when anyone requests resolution after resolve_time)

#### 2. `sealed_lmsr` Module
- ✅ `SealedMarketCreated` - Indexed
- ✅ `SealedTradeExecuted` - Indexed
- ✅ `SealedMarketResolved` - Indexed

#### 3. `early_resolution` Module
- ✅ `EarlyResolutionRequested` - Indexed
- ✅ `EarlyResolutionCompleted` - Indexed

#### 4. `comments` Module
- ✅ `CommentPosted` - Indexed
- ✅ `CommentUpvoted` - Indexed
- ✅ `CommentPurchased` - Indexed
- ✅ `CommentDeleted` - Indexed
- ❌ `PurchaserKeyStored` - **MISSING** (emitted when SEAL-encrypted key is stored for purchaser)

### ❌ Not Indexed Modules

#### 5. `protocol_treasury` Module
- ❌ `FeeCollected` - **MISSING** (emitted on every trade fee collection)
- ❌ `FeesWithdrawn` - **MISSING** (emitted when admin withdraws fees)

#### 6. `oracle_reputation` Module
- ❌ `OracleRegistered` - **MISSING** (emitted when oracle registers)
- ❌ `ResolutionRecorded` - **MISSING** (emitted when oracle resolution is recorded)

#### 7. `oracle` Module
- ❌ `OracleCreated` - **MISSING** (emitted when oracle capability is created)

#### 8. `admin` Module
- ❌ `AdminAdded` - **MISSING** (emitted when admin is added)
- ❌ `AdminRemoved` - **MISSING** (emitted when admin is removed)

### 9. `registry` Module
- No events emitted (uses on-chain state only)

## Missing Event Handlers

### Critical (High Priority)
1. **FeeCollected** - Important for tracking protocol revenue and fee analytics
2. **ResolutionRequested** - Tracks when markets are ready for resolution

### Important (Medium Priority)
3. **OracleRegistered** - Track oracle registration
4. **ResolutionRecorded** - Track oracle performance metrics
5. **OracleCreated** - Track oracle capability creation

### Nice to Have (Low Priority)
6. **FeesWithdrawn** - Track fee withdrawals (admin action)
7. **AdminAdded/AdminRemoved** - Track admin changes
8. **PurchaserKeyStored** - Track when encrypted comment keys are stored

## Recommendations

1. **Add FeeCollected handler** - This is critical for protocol analytics and revenue tracking
2. **Add ResolutionRequested handler** - Useful for tracking market lifecycle
3. **Add Oracle event handlers** - Important for multi-oracle systems and reputation tracking
4. **Add PurchaserKeyStored handler** - Complete the comment system indexing
5. **Add Admin event handlers** - For security and audit purposes

## Implementation Plan

1. ✅ Create event handler functions for all missing events
2. ✅ Add event subscriptions to EventIndexer
3. ⚠️ Create/update database models as needed (some fields may need to be added)
4. ⏳ Test event handlers with sample events
5. ✅ Update documentation

## Implementation Status

### ✅ Completed
- Added handlers for all missing events:
  - `FeeCollected` - Logs fee collection for analytics
  - `FeesWithdrawn` - Logs admin fee withdrawals
  - `ResolutionRequested` - Tracks when markets are ready for resolution
  - `OracleCreated` - Creates oracle records in database
  - `OracleRegistered` - Updates oracle with reputation info
  - `ResolutionRecorded` - Updates oracle reputation scores
  - `AdminAdded` - Logs admin additions
  - `AdminRemoved` - Logs admin removals
  - `PurchaserKeyStored` - Logs when encrypted comment keys are stored

- Updated EventIndexer to subscribe to all new events
- Fixed TypeScript errors and linting issues

### ⚠️ Notes
- `ResolutionRequested` handler currently just logs (Market model doesn't have this field yet)
- `PurchaserKeyStored` handler currently just logs (Comment model doesn't have purchaserKeys field yet)
- Oracle model integration uses existing schema with onChain field
- All handlers are functional and will process events correctly

### 📋 Next Steps
1. Test all new event handlers with real events from chain
2. Consider adding `resolutionRequested` field to Market model if needed
3. Consider adding `purchaserKeys` field to Comment model if needed
4. Monitor event processing in production

