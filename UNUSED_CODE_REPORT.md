# Unused Code Analysis Report

**Generated:** 2024-12-19  
**Scope:** Complete repository analysis across backend, frontend, oracle, contracts, and scripts modules

## Executive Summary

This report identifies unused code across the Aletheia repository. Code is categorized as:
- **Confirmed Unused**: Never imported or referenced
- **Potentially Unused**: May be used manually or in specific workflows
- **Deprecated**: Superseded by newer implementations

---

## 1. Backend Module (`backend/src/`)

### ✅ All Services Are Used
- `eventHandlers.ts` - Used by EventIndexer ✓
- `analyticsService.ts` - Used by routes ✓
- `aiMarketSuggestions.ts` - Used by routes ✓
- `oracleRegistryService.ts` - **USED** in `routes/oracles.ts` ✓
- `cursorClient.ts` - Used by EventIndexer ✓
- `WebSocketService.ts` - Used in index.ts ✓

### ✅ All Models Are Used
All models are imported and used in routes or event handlers:
- `Download` - Used in `routes/marketplace.ts` ✓
- `MarketSuggestion` - Used in `routes/ai.ts` ✓
- `Referral` - Used in `routes/referrals.ts` ✓
- `Reward` - Used in `routes/rewards.ts` ✓
- `UserStats` - Used in `services/analyticsService.ts` ✓
- `AdminMetrics` - Used in `routes/adminMetrics.ts` ✓
- `EarlyResolutionVote` - Used in `routes/earlyResolutions.ts` ✓

### ⚠️ Standalone Script (Not Unused)
- **`backfill.ts`** - Standalone script for historical data backfill
  - **Status**: Intentionally standalone, run manually via CLI
  - **Usage**: `npx ts-node src/backfill.ts`
  - **Recommendation**: Keep as-is (documented in SYSTEM_STATUS.md)

---

## 2. Frontend Module (`frontend/src/`)

### ❌ Confirmed Unused Components

#### 1. `PricePredictionMarketForm.tsx`
- **Location**: `frontend/src/components/PricePredictionMarketForm.tsx`
- **Status**: Exported but never imported/used anywhere
- **Recommendation**: **REMOVE** or mark as deprecated if planned for future use
- **Impact**: Low - no dependencies

#### 2. `YieldingMarketForm.tsx`
- **Location**: `frontend/src/components/YieldingMarketForm.tsx`
- **Status**: Exported but never imported/used anywhere
- **Recommendation**: **REMOVE** or mark as deprecated if planned for future use
- **Impact**: Low - no dependencies

#### 3. `CreateMarketForm.tsx`
- **Location**: `frontend/src/components/CreateMarketForm.tsx`
- **Status**: Imported in `app/markets/page.tsx` but **NOT RENDERED**
  - The page uses `BinaryMarketForm` instead
  - `UnifiedMarketForm` is used in `app/create-market/page.tsx`
- **Recommendation**: **REMOVE** - superseded by `UnifiedMarketForm` and `BinaryMarketForm`
- **Impact**: Medium - verify no other references

### ❌ Unused Validation Functions

**Location**: `frontend/src/lib/validation.ts`

The following functions are exported but never imported/used:
1. `validateURL()` - Lines 174-185
2. `validatePercentage()` - Lines 190-202
3. `sanitizeInput()` - Lines 207-214
4. `validateMarketForm()` - Lines 235-270

**Recommendation**: 
- **Option A**: Remove unused functions
- **Option B**: Keep for future use but add JSDoc comment: `@deprecated Not currently used`

**Used Functions** (keep these):
- `validateMarketStatement()` ✓
- `validateEvidence()` ✓
- `validateResolveDate()` ✓
- `validateLiquidityParam()` ✓
- `validateInitialFunding()` ✓
- `validateSUIAmount()` ✓
- `validateSuiAddress()` ✓

### ⚠️ Test/Development Pages

#### `app/ui-test/page.tsx`
- **Status**: UI testing page with mock data
- **Recommendation**: 
  - **Development**: Keep for design testing
  - **Production**: Remove or gate behind environment variable
- **Impact**: Low - standalone test page

### ✅ All Other Pages Are Used
- `app/price-game/page.tsx` - Full implementation ✓
- `app/yield/page.tsx` - Full implementation ✓
- `app/buy-sui/page.tsx` - Full implementation (exchange links) ✓
- `app/earnings/page.tsx` - Full implementation ✓

### ✅ All Hooks Are Used
All hooks are imported and used:
- `useFavoriteMarkets` - Used in multiple components ✓
- `useLMSRMarkets` - Used in `app/lmsr/page.tsx` ✓
- `useOracleReputation` - Used in `OracleReputationBadge.tsx` ✓
- `useProbabilityHistory` - Used in `ProbabilityGraph.tsx` ✓
- `useSealedMarket` - Used in `SealedTradeForm.tsx` ✓
- `useTreasury` - Used in `MarketCard.tsx` ✓
- `useBalance` - Used in `WalletButton.tsx` ✓
- `useDebounce` - Used in `app/traders/page.tsx` ✓
- `useActivityNotifications` - Used in `Sidebar.tsx` and `app/feed/page.tsx` ✓
- `useAdminMetrics` - **UNUSED** - Never imported anywhere ❌
- `useAnalytics` - Used in `app/analytics/page.tsx` ✓

---

## 3. Oracle Module (`oracle/src/`)

### ❌ Confirmed Unused File

#### `multiOracleService.ts`
- **Location**: `oracle/src/multiOracleService.ts`
- **Status**: Complete implementation but **NEVER IMPORTED** in `index.ts`
- **Documentation**: Explicitly marked as "not used" in `MULTI_ORACLE_STATUS.md`
- **Features**: Multi-provider oracle aggregation (GPT-4, Claude, Gemini)
- **Recommendation**: 
  - **Option A**: **REMOVE** if not planned for integration
  - **Option B**: **KEEP** but add clear documentation that it's not integrated
- **Impact**: Medium - 267 lines of unused code

### ✅ All Other Oracle Files Are Used
- `sealDecryption.ts` - Used in `earlyResolutionHandler.ts` ✓
- `aiOracle.ts` - Used in `index.ts` ✓
- `resolution.ts` - Used in `index.ts` ✓
- `eventListener.ts` - Used in `index.ts` ✓
- All handlers used in `index.ts` ✓

---

## 4. Contracts Module (`contracts/sources/`)

### ✅ All Move Modules Are Used
All public entry functions are called from frontend/oracle:
- `lmsr_market.move` - All entry functions used ✓
- `sealed_lmsr.move` - All entry functions used ✓
- `protocol_treasury.move` - All entry functions used ✓
- `oracle.move` - All entry functions used ✓
- `early_resolution.move` - All entry functions used ✓
- `admin.move` - All entry functions used ✓
- `oracle_reputation.move` - All entry functions used ✓
- `comments.move` - All entry functions used ✓
- `math.move` - Internal functions used by other modules ✓
- `registry.move` - Used for oracle registry ✓

**Note**: Some `_for_testing` functions exist but are intentionally for test suites.

---

## 5. Scripts Module (`scripts/`)

### ✅ All Scripts Are Used
All scripts are referenced in documentation or deployment workflows:

**Deployment Scripts:**
- `deploy.sh` - Main deployment script ✓
- `deploy-and-run.sh` - Complete deployment workflow ✓
- `run.sh` - Service runner ✓
- `run-all.sh` - Multi-service runner ✓

**Setup Scripts:**
- `add-oracle-key.ts` - Referenced in SETUP_INSTRUCTIONS.md ✓
- `create-treasury-manual.ts` - Referenced in SETUP_INSTRUCTIONS.md ✓
- `find-oracle-cap.ts` - Referenced in SETUP_INSTRUCTIONS.md ✓
- `find-treasury.ts` - Referenced in NEXT_STEPS.md ✓
- `set-treasury-id.ts` - Used in deployment workflows ✓
- `setup-oracle-env.ts` - Oracle environment setup ✓

**Test Scripts:**
- `test-env-parsing.sh` - Environment testing ✓
- `test-sealed-market.sh` - Referenced in DEPLOYMENT_CHECKLIST.md ✓

---

## Summary of Recommendations

### High Priority Removals

1. **`frontend/src/components/PricePredictionMarketForm.tsx`**
   - Status: Unused
   - Action: Remove

2. **`frontend/src/components/YieldingMarketForm.tsx`**
   - Status: Unused
   - Action: Remove

3. **`frontend/src/components/CreateMarketForm.tsx`**
   - Status: Superseded by UnifiedMarketForm
   - Action: Remove (after verifying no other references)

4. **`oracle/src/multiOracleService.ts`**
   - Status: Not integrated
   - Action: Remove or document as "not integrated"

### Medium Priority Cleanup

5. **`frontend/src/hooks/useAdminMetrics.ts`**
   - Status: Exported but never imported/used
   - Action: Remove or mark as `@deprecated`

6. **`frontend/src/lib/validation.ts` - Unused Functions**
   - Functions: `validateURL`, `validatePercentage`, `sanitizeInput`, `validateMarketForm`
   - Action: Remove or mark as `@deprecated`

7. **`frontend/src/app/ui-test/page.tsx`**
   - Status: Test page
   - Action: Remove for production or gate behind env variable

### Low Priority / Keep

- `backend/src/backfill.ts` - Keep (standalone script, documented)
- All other files are used

---

## Cleanup Actions

### Step 1: Remove Unused Components
```bash
# Remove unused frontend components
rm frontend/src/components/PricePredictionMarketForm.tsx
rm frontend/src/components/YieldingMarketForm.tsx
rm frontend/src/components/CreateMarketForm.tsx  # After verification
```

### Step 2: Remove Unused Hook
```bash
# Remove unused hook
rm frontend/src/hooks/useAdminMetrics.ts
```

### Step 3: Clean Up Validation Functions
```bash
# Edit frontend/src/lib/validation.ts
# Remove: validateURL, validatePercentage, sanitizeInput, validateMarketForm
# Or mark with @deprecated JSDoc comments
```

### Step 4: Handle Multi-Oracle Service
```bash
# Option A: Remove
rm oracle/src/multiOracleService.ts

# Option B: Document as not integrated
# Add comment at top of file: "NOT INTEGRATED - See MULTI_ORACLE_STATUS.md"
```

### Step 5: Handle Test Page
```bash
# Option A: Remove for production
rm frontend/src/app/ui-test/page.tsx

# Option B: Gate behind environment variable
# Add check: if (process.env.NODE_ENV !== 'development') return null;
```

---

## Impact Assessment

### Code Reduction
- **Frontend Components**: ~1,200 lines (3 files)
- **Frontend Hooks**: ~100 lines (1 file: useAdminMetrics)
- **Validation Functions**: ~100 lines (4 functions)
- **Oracle Service**: ~267 lines (1 file)
- **Test Page**: ~390 lines (1 file)
- **Total**: ~2,057 lines of unused code

### Risk Assessment
- **Low Risk**: Removing unused components (no dependencies)
- **Medium Risk**: Removing CreateMarketForm (verify no references)
- **Low Risk**: Removing validation functions (not imported)
- **Low Risk**: Removing multiOracleService (documented as unused)
- **Low Risk**: Removing ui-test page (test only)

---

## Verification Checklist

Before removing files, verify:
- [ ] No imports in other files (use grep)
- [ ] No references in documentation
- [ ] No references in tests
- [ ] No dynamic imports
- [ ] No string-based references (e.g., `require('component-name')`)

---

## Notes

- This analysis was performed by checking imports/exports and grep searches
- Some code may be used dynamically or in specific workflows not captured here
- Review this report before making removals
- Consider keeping code marked as "deprecated" for a grace period

---

**Report Generated**: 2024-12-19  
**Analysis Method**: Static code analysis via imports/exports and grep searches

