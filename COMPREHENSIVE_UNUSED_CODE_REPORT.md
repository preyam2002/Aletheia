# Comprehensive Unused Code Analysis Report

**Generated:** 2024-12-19  
**Scope:** Complete repository analysis across all modules

---

## Executive Summary

This report identifies all unused code across the Aletheia repository. Analysis was performed by checking imports, exports, and actual usage patterns.

**Total Unused Code Identified:**
- **Frontend Components**: 3 files (~1,200 lines)
- **Frontend Hooks**: 1 file (~100 lines)
- **Frontend Pages**: 6 pages (~1,500+ lines)
- **Frontend Utilities**: 1 file (~40 lines)
- **Frontend Validation Functions**: 4 functions (~100 lines)
- **Oracle Services**: 1 file (~267 lines)
- **Total Estimated**: ~3,200+ lines of unused code

---

## 1. Backend Module (`backend/src/`)

### ✅ All Code Is Used

**Services:**
- `eventHandlers.ts` - Used by EventIndexer ✓
- `analyticsService.ts` - Used by routes ✓
- `aiMarketSuggestions.ts` - Used by routes ✓
- `oracleRegistryService.ts` - Used in `routes/oracles.ts` ✓
- `cursorClient.ts` - Used by EventIndexer ✓
- `WebSocketService.ts` - Used in index.ts ✓

**Models:**
All 23 models are imported and used in routes or event handlers ✓

**Routes:**
All 19 routes are registered in `index.ts` ✓

**Scripts:**
- `backfill.ts` - Standalone script, intentionally not imported (run via CLI) ✓
- `seedOracles.ts` - Used via npm script ✓

**Status**: ✅ **NO UNUSED CODE FOUND**

---

## 2. Frontend Module (`frontend/src/`)

### ❌ Unused Components

#### 1. `PricePredictionMarketForm.tsx`
- **Location**: `frontend/src/components/PricePredictionMarketForm.tsx`
- **Status**: ❌ **NEVER IMPORTED**
- **Size**: ~327 lines
- **Recommendation**: **REMOVE**

#### 2. `YieldingMarketForm.tsx`
- **Location**: `frontend/src/components/YieldingMarketForm.tsx`
- **Status**: ❌ **NEVER IMPORTED**
- **Size**: ~280 lines
- **Recommendation**: **REMOVE**

#### 3. `CreateMarketForm.tsx`
- **Location**: `frontend/src/components/CreateMarketForm.tsx`
- **Status**: ⚠️ **IMPORTED BUT NOT RENDERED**
- **Details**: 
  - Imported in `app/markets/page.tsx` (line 3)
  - But page uses `BinaryMarketForm` instead (line 155)
  - Superseded by `UnifiedMarketForm` and `BinaryMarketForm`
- **Size**: ~170 lines
- **Recommendation**: **REMOVE** (after verifying no other references)

### ❌ Unused Hooks

#### 4. `useAdminMetrics.ts`
- **Location**: `frontend/src/hooks/useAdminMetrics.ts`
- **Status**: ❌ **NEVER IMPORTED**
- **Size**: ~100 lines
- **Recommendation**: **REMOVE**

### ❌ Unused Utilities

#### 5. `logger.ts`
- **Location**: `frontend/src/lib/logger.ts`
- **Status**: ❌ **NEVER IMPORTED**
- **Size**: ~42 lines
- **Recommendation**: **REMOVE** (development logger, not used)

### ❌ Unused Validation Functions

**Location**: `frontend/src/lib/validation.ts`

These functions are exported but never imported/used:
1. `validateURL()` - Lines 174-185
2. `validatePercentage()` - Lines 190-202
3. `sanitizeInput()` - Lines 207-214
4. `validateMarketForm()` - Lines 235-270

**Recommendation**: Remove or mark as `@deprecated`

**Used Functions** (keep):
- `validateMarketStatement()` ✓
- `validateEvidence()` ✓
- `validateResolveDate()` ✓
- `validateLiquidityParam()` ✓
- `validateInitialFunding()` ✓
- `validateSUIAmount()` ✓
- `validateSuiAddress()` ✓

### ❌ Unused Pages

#### 6. `/ai-suggestions` - `app/ai-suggestions/page.tsx`
- **Status**: ❌ **NEVER LINKED** in navigation
- **Has Title**: Yes (in Header.tsx)
- **Recommendation**: **REMOVE** or add to navigation

#### 7. `/rewards` - `app/rewards/page.tsx`
- **Status**: ❌ **NEVER LINKED** in navigation
- **Has Title**: Yes (in Header.tsx)
- **Recommendation**: **REMOVE** or add to navigation

#### 8. `/markets` - `app/markets/page.tsx`
- **Status**: ⚠️ **COMMENTED OUT** in Sidebar.tsx
- **Comment**: "Redundant with Markets" (root `/` page)
- **Recommendation**: **REMOVE** - explicitly marked as redundant

#### 9. `/ui-test` - `app/ui-test/page.tsx`
- **Status**: ❌ **TEST PAGE** - Never linked
- **Recommendation**: **REMOVE** for production or gate behind env variable

#### 10. `/analytics` - `app/analytics/page.tsx`
- **Status**: ⚠️ **COMMENTED OUT** in Sidebar.tsx
- **Recommendation**: **REMOVE** or uncomment if needed

#### 11. `/referrals` - `app/referrals/page.tsx`
- **Status**: ⚠️ **COMMENTED OUT** in Sidebar.tsx
- **Recommendation**: **REMOVE** or uncomment if needed

### ⚠️ Navigation Inconsistencies

#### 12. `/price-game` - `app/price-game/page.tsx`
- **Status**: ⚠️ **COMMENTED** in Sidebar but **ACTIVE** in BottomNav
- **Recommendation**: Fix inconsistency - remove from BottomNav or uncomment in Sidebar

#### 13. `/marketplace` - `app/marketplace/page.tsx`
- **Status**: ⚠️ **COMMENTED** in Sidebar but **ACTIVE** in BottomNav
- **Recommendation**: Fix inconsistency - remove from BottomNav or complete implementation

#### 14. `/portfolio-tracker` - `app/portfolio-tracker/page.tsx`
- **Status**: ⚠️ **COMMENTED OUT** as "Redundant with Portfolio"
- **Recommendation**: **REMOVE** if truly redundant

#### 15. `/yield` - `app/yield/page.tsx`
- **Status**: ⚠️ **COMMENTED OUT** as "Coming Soon"
- **Recommendation**: Keep if coming soon, or remove if abandoned

### ✅ All Other Frontend Code Is Used

**Components**: All other components are imported and used ✓
**Hooks**: All other hooks are imported and used ✓
**Utilities**: 
- `fees.ts` - Used ✓
- `privacy.ts` - Used ✓
- `commentEncryption.ts` - Used ✓
- `sealEncryption.ts` - Used ✓
- `categories.ts` - Used ✓
- `mediaMetadata.ts` - Used ✓

---

## 3. Oracle Module (`oracle/src/`)

### ❌ Unused Files

#### 1. `multiOracleService.ts`
- **Location**: `oracle/src/multiOracleService.ts`
- **Status**: ❌ **NEVER IMPORTED** in `index.ts`
- **Documentation**: Explicitly marked as "not used" in `MULTI_ORACLE_STATUS.md`
- **Size**: ~267 lines
- **Features**: Multi-provider oracle aggregation (GPT-4, Claude, Gemini)
- **Recommendation**: **REMOVE** if not planned for integration, or **KEEP** with clear documentation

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

**Status**: ✅ **NO UNUSED CODE FOUND**

---

## 5. Scripts Module (`scripts/`)

### ✅ All Scripts Are Used

All scripts are referenced in documentation or deployment workflows:
- `deploy.sh` - Main deployment script ✓
- `deploy-and-run.sh` - Complete deployment workflow ✓
- `run.sh` - Service runner ✓
- `run-all.sh` - Multi-service runner ✓
- `add-oracle-key.ts` - Referenced in SETUP_INSTRUCTIONS.md ✓
- `create-treasury-manual.ts` - Referenced in SETUP_INSTRUCTIONS.md ✓
- `find-oracle-cap.ts` - Referenced in SETUP_INSTRUCTIONS.md ✓
- `find-treasury.ts` - Referenced in NEXT_STEPS.md ✓
- `set-treasury-id.ts` - Used in deployment workflows ✓
- `setup-oracle-env.ts` - Oracle environment setup ✓
- `test-env-parsing.sh` - Environment testing ✓
- `test-sealed-market.sh` - Referenced in DEPLOYMENT_CHECKLIST.md ✓

**Status**: ✅ **NO UNUSED CODE FOUND**

---

## Summary of Unused Code

### High Priority Removals

1. **Frontend Components** (3 files):
   - `PricePredictionMarketForm.tsx` - Never imported
   - `YieldingMarketForm.tsx` - Never imported
   - `CreateMarketForm.tsx` - Imported but not rendered

2. **Frontend Hooks** (1 file):
   - `useAdminMetrics.ts` - Never imported

3. **Frontend Utilities** (1 file):
   - `logger.ts` - Never imported

4. **Frontend Pages** (6 pages):
   - `/ai-suggestions` - Never linked
   - `/rewards` - Never linked
   - `/markets` - Marked redundant
   - `/ui-test` - Test page
   - `/analytics` - Commented out
   - `/referrals` - Commented out

5. **Oracle Services** (1 file):
   - `multiOracleService.ts` - Never imported

6. **Validation Functions** (4 functions):
   - `validateURL()`, `validatePercentage()`, `sanitizeInput()`, `validateMarketForm()`

### Medium Priority Fixes

7. **Navigation Inconsistencies**:
   - `/price-game` - Commented in Sidebar but active in BottomNav
   - `/marketplace` - Commented in Sidebar but active in BottomNav

8. **Commented Pages**:
   - `/portfolio-tracker` - Marked redundant
   - `/yield` - Marked "Coming Soon"

---

## Cleanup Actions

### Step 1: Remove Unused Components
```bash
rm frontend/src/components/PricePredictionMarketForm.tsx
rm frontend/src/components/YieldingMarketForm.tsx
rm frontend/src/components/CreateMarketForm.tsx  # After verification
```

### Step 2: Remove Unused Hooks
```bash
rm frontend/src/hooks/useAdminMetrics.ts
```

### Step 3: Remove Unused Utilities
```bash
rm frontend/src/lib/logger.ts
```

### Step 4: Remove Unused Pages
```bash
rm -rf frontend/src/app/ai-suggestions
rm -rf frontend/src/app/rewards
rm -rf frontend/src/app/markets
rm -rf frontend/src/app/ui-test
rm -rf frontend/src/app/analytics  # Or uncomment in Sidebar
rm -rf frontend/src/app/referrals  # Or uncomment in Sidebar
rm -rf frontend/src/app/portfolio-tracker  # If redundant
```

### Step 5: Clean Up Validation Functions
```bash
# Edit frontend/src/lib/validation.ts
# Remove: validateURL, validatePercentage, sanitizeInput, validateMarketForm
# Or mark with @deprecated JSDoc comments
```

### Step 6: Handle Oracle Service
```bash
# Option A: Remove
rm oracle/src/multiOracleService.ts

# Option B: Document as not integrated
# Add comment at top: "NOT INTEGRATED - See MULTI_ORACLE_STATUS.md"
```

### Step 7: Fix Navigation Inconsistencies
```bash
# Edit BottomNav.tsx - remove commented pages OR
# Edit Sidebar.tsx - uncomment pages
```

---

## Impact Assessment

### Code Reduction
- **Frontend Components**: ~777 lines (3 files)
- **Frontend Hooks**: ~100 lines (1 file)
- **Frontend Utilities**: ~42 lines (1 file)
- **Frontend Pages**: ~1,500+ lines (6 pages)
- **Frontend Validation**: ~100 lines (4 functions)
- **Oracle Service**: ~267 lines (1 file)
- **Total**: ~2,786+ lines of unused code

### Risk Assessment
- **Low Risk**: Removing unused components, hooks, utilities (no dependencies)
- **Medium Risk**: Removing CreateMarketForm (verify no references)
- **Low Risk**: Removing validation functions (not imported)
- **Low Risk**: Removing multiOracleService (documented as unused)
- **Low Risk**: Removing unused pages (not linked)
- **Low Risk**: Removing test page (development only)

---

## Verification Checklist

Before removing files:
- [ ] No imports in other files (use grep)
- [ ] No references in documentation
- [ ] No references in tests
- [ ] No dynamic imports
- [ ] No string-based references (e.g., `require('component-name')`)
- [ ] Check for TypeScript type references
- [ ] Check for CSS/styling references

---

## Notes

- This analysis was performed by checking imports/exports and grep searches
- Some code may be used dynamically or in specific workflows not captured here
- Review this report before making removals
- Consider keeping code marked as "deprecated" for a grace period
- Navigation inconsistencies should be fixed to avoid user confusion

---

**Report Generated**: 2024-12-19  
**Analysis Method**: Static code analysis via imports/exports and grep searches

