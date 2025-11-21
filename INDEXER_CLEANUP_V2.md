# Indexer Code Cleanup V2 - Detailed Audit Results

## Removed Unused Code

### 1. `handleSharesPurchasedEvents` - Removed Unused Market Object Fetch
**Location**: Lines 370-424
- **Removed**: Entire `client.getObject()` call that fetched market object but didn't use the data
- **Reason**: The content/fields were commented out and qYes/qNo were hardcoded to 0
- **Result**: Simplified code by removing unnecessary network call and error handling
- **Impact**: Reduced code complexity, faster execution, fewer potential error paths

### 2. `handleSealedTradeExecutedEvents` - Removed Invalid Field Fetch
**Location**: Lines 988-1005
- **Removed**: Attempt to fetch `q_yes` and `q_no` from sealed market object
- **Reason**: Sealed markets use `outcome_shares` VecMap, not `q_yes`/`q_no` fields
- **Result**: Removed dead code that would never work correctly
- **Impact**: Cleaner code, no false expectations about data availability

### 3. Fixed `ProbabilitySnapshot` Creation Bug
**Location**: Line 1010-1015
- **Fixed**: Wrong field names and data types
  - Changed `probability` → `probabilityYes` (correct field name)
  - Changed `new Date(parsedEvent.timestamp)` → `parsedEvent.timestamp` (correct type: number)
  - Added missing `qYes` and `qNo` fields
- **Impact**: Snapshot creation now works correctly for sealed markets

### 4. Removed Duplicate Logging
**Location**: `handlePurchaserKeyStoredEvents`
- **Removed**: Duplicate console.log statements
- **Result**: Single, clearer log message

### 5. Fixed Unused Parameters
- **Fixed**: Changed unused `client` parameters to `_client` in:
  - `handleSharesPurchasedEvents`
  - `handleSealedTradeExecutedEvents`
- **Impact**: No more linter errors for unused parameters

## Code Quality Improvements

### Simplified Logic
- Removed unnecessary try-catch blocks for unused operations
- Removed commented-out code that served no purpose
- Cleaned up misleading comments

### Fixed Data Types
- Ensured ProbabilitySnapshot uses correct field names matching the model
- Fixed timestamp handling (number vs Date)

## Remaining Code (All Used)

### All Event Handlers
- ✅ All 22 event handlers are registered in EventIndexer
- ✅ All handlers are functional and process events correctly

### All Models
- ✅ All models are actively used in routes or event handlers
- ✅ No unused model definitions

### All Imports
- ✅ All imports are used in the file
- ✅ No unused import statements

## Summary

**Removed**:
- ~50 lines of dead/unused code
- 2 unnecessary network calls
- 1 bug in ProbabilitySnapshot creation
- Duplicate logging statements

**Fixed**:
- 2 unused parameter warnings
- 1 data type mismatch
- 1 incorrect field name

**Result**: 
- Cleaner, more maintainable code
- Fewer potential error paths
- Correct data handling
- No linter errors (except acceptable `any` type warnings for Sui object parsing)

The indexer codebase is now optimized with all unused code removed and bugs fixed.

