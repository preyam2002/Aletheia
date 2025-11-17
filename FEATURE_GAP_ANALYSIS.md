# Feature Implementation Gap Analysis

## 🔍 Overview

This document identifies features that exist in one part of the Aletheia codebase but are not fully integrated across all layers (contracts, backend, oracle service, frontend).

---

## 🚨 Major Gaps

### 1. **On-Chain Oracle Reputation System** ⚠️ CRITICAL GAP

**Contract**: `contracts/sources/oracle_reputation.move`

**What exists in contract**:
- `OracleReputation` struct with comprehensive metrics:
  - Total/correct/incorrect resolutions
  - Confidence calibration scores
  - Average response time tracking
  - **Staking system** (stake_amount, slashed_amount)
  - **Reputation score** (0-100) calculation
  - **Slashing mechanism** for incorrect predictions
- `OracleRegistry` - Global oracle tracking
- Functions:
  - `register_oracle()` - Register new oracle on-chain
  - `record_resolution()` - Record oracle decision with confidence
  - `slash_oracle()` - Slash stake for poor performance
  - `update_reputation()` - Auto-calculate reputation from accuracy
  - `get_reputation()` - Query oracle stats

**What exists in backend**:
- Oracle model in MongoDB with:
  - Trust score (off-chain calculation)
  - Accuracy rate
  - Stakes field (but not enforced on-chain)
  - No slashing implementation
  - No integration with on-chain OracleRegistry

**What exists in frontend**:
- `OracleReputationBadge` component (displays reputation)
- Uses **mock/off-chain data** only
- No queries to on-chain `OracleRegistry`
- No stake/slashing display

**What's missing**:
1. ❌ Backend service to sync with on-chain `OracleRegistry`
2. ❌ Frontend queries to on-chain oracle reputation data
3. ❌ Stake deposit UI when registering oracles
4. ❌ Slashing execution integration
5. ❌ Real-time reputation score updates from chain
6. ❌ On-chain reputation as source of truth vs. off-chain MongoDB

**Impact**: High - Oracle reputation is currently off-chain only, missing trustless on-chain tracking

**Recommendation**:
- Integrate on-chain oracle registration in backend
- Sync reputation scores from chain to MongoDB
- Display on-chain reputation in frontend
- Implement stake/slash UI for oracle operators

---

### 2. **Oracle Service ↔ Backend Multi-Oracle Integration** ⚠️ MEDIUM GAP

**What exists in oracle service**:
- `multiOracleService.ts` with:
  - Multi-provider support (GPT-4, Claude, Gemini)
  - Weighted consensus calculation
  - Provider reputation weights
  - Parallel oracle queries

**What exists in backend**:
- Oracle model with multiple oracle types (AI/Admin/Hybrid)
- OracleResolution model with consensus voting
- API for creating resolutions and submitting opinions

**What's missing**:
1. ❌ Oracle service doesn't integrate with backend's OracleResolution API
2. ❌ AI oracles in backend don't trigger oracle service queries
3. ❌ Consensus results from oracle service not saved to backend
4. ❌ No automatic AI oracle opinion submission to backend
5. ❌ Provider weights in oracle service not synced with backend trust scores

**Impact**: Medium - Multi-oracle consensus exists in two separate systems

**Recommendation**:
- Create integration layer between oracle service and backend
- AI oracle types should automatically query oracle service
- Save oracle service consensus to OracleResolution model

---

### 3. **On-Chain Staking & Slashing for Oracles** ⚠️ HIGH PRIORITY

**Contract capability**:
```move
public fun slash_oracle(
    registry: &mut OracleRegistry,
    oracle_reputation_id: ID,
    slash_amount: u64,
    reason: String,
    ctx: &mut TxContext,
)
```

**What's missing**:
1. ❌ No UI for oracle staking when registering
2. ❌ No slashing execution in backend/oracle service
3. ❌ No automatic slashing triggers for incorrect resolutions
4. ❌ No stake withdrawal after unlock period
5. ❌ No display of slashed amounts in admin dashboard

**Impact**: High - Security mechanism not active

**Recommendation**:
- Add stake deposit requirement to oracle creation flow
- Implement automatic slashing for incorrect predictions
- Display stake/slash history in oracle management UI

---

## ✅ Well-Integrated Features

### 1. **Multi-Outcome Markets** ✅
- ✅ Contract: `multi_outcome_lmsr.move`
- ✅ Frontend: `MultiOutcomeMarketForm`, `MultiOutcomeMarketCard`, `MultiOutcomeTradingPanel`
- ✅ Backend: Event indexing for multi-outcome markets

### 2. **Yield Vault** ✅
- ✅ Contract: `yield_vault.move`
- ✅ Frontend: `/yield/page.tsx` with deposit/withdraw/claim UI
- ✅ Integration: Direct contract calls from frontend

### 3. **Price Prediction Markets** ✅
- ✅ Contract: `price_prediction.move`
- ✅ Frontend: `PricePredictionMarketForm`
- ✅ Backend: Event indexing

### 4. **Yielding Markets** ✅
- ✅ Contract: `yielding_market.move`
- ✅ Frontend: `YieldingMarketForm`, `YieldingMarketCard`
- ✅ Backend: Event handlers in `EventIndexer.ts`

### 5. **SEAL Encrypted Comments & Evidence** ✅
- ✅ Contract: `comments.move` with SEAL encryption
- ✅ Frontend: Comment submission with encryption
- ✅ Oracle service: `sealDecryption.ts` for oracle-only access

### 6. **Admin Capability System** ✅
- ✅ Contract: `admin.move` with AdminCap
- ✅ Frontend: `/admin/page.tsx` for admin management
- ✅ Backend: Event indexing for admin operations

---

## 📊 Minor Gaps

### 1. **Early Resolution** (Partial Integration)

**Contract**: `early_resolution.move`
- Has `request_early_resolution()` function
- Requires majority token holder approval

**Oracle Service**: `earlyResolutionHandler.ts`
- Handles early resolution events
- Distributes winnings early

**What's missing**:
- ❌ Frontend UI to request early resolution
- ❌ Display of early resolution requests to token holders
- ❌ Voting UI for token holder approval

### 2. **Auto-Distribution Service** (Oracle → Backend Gap)

**Oracle Service**: `autoDistribution.ts`
- Automatically distributes winnings after resolution

**Backend**:
- No tracking of auto-distribution status
- No API for distribution history

**What's missing**:
- ❌ Backend model for distribution records
- ❌ Frontend display of distribution status
- ❌ Manual distribution trigger UI

### 3. **Registry System Integration**

**Contract**: `registry.move`
- Global market registry on-chain

**Backend**:
- Markets stored in MongoDB
- No sync with on-chain registry

**What's missing**:
- ❌ Verification that backend markets exist on-chain
- ❌ Sync mechanism for on-chain registry
- ❌ Display of on-chain vs. off-chain market count

---

## 🔧 Recommended Priority Order

### Priority 1: Critical (Week 1-2)
1. **On-Chain Oracle Reputation Integration**
   - Sync backend with `OracleRegistry` contract
   - Display on-chain reputation in frontend
   - Implement oracle registration with staking

### Priority 2: High (Week 3-4)
2. **Oracle Slashing System**
   - Implement automatic slashing for incorrect predictions
   - Add slashing UI and history display
   - Stake withdrawal after lock period

3. **Oracle Service ↔ Backend Integration**
   - Connect `multiOracleService.ts` with backend OracleResolution API
   - Auto-submit AI oracle opinions
   - Sync reputation weights

### Priority 3: Medium (Week 5-6)
4. **Early Resolution UI**
   - Add request early resolution button
   - Display pending requests to token holders
   - Voting mechanism UI

5. **Distribution Tracking**
   - Backend model for distribution records
   - Frontend display of distribution status
   - Manual distribution trigger

### Priority 4: Low (Week 7-8)
6. **On-Chain Registry Sync**
   - Verify backend markets exist on-chain
   - Display sync status
   - Auto-sync mechanism

---

## 📋 Implementation Checklist

### On-Chain Oracle Reputation (Priority 1)

**Backend Tasks**:
- [ ] Create service to query `OracleRegistry` from chain
- [ ] Sync on-chain reputation to MongoDB Oracle model
- [ ] Add cron job to update reputation scores from chain
- [ ] Create API endpoint: `GET /api/oracles/:address/on-chain-reputation`
- [ ] Update oracle creation to register on-chain

**Frontend Tasks**:
- [ ] Query on-chain oracle reputation in `useOracles` hook
- [ ] Display on-chain vs. off-chain reputation comparison
- [ ] Add stake deposit field to oracle creation form
- [ ] Show stake amount and lock period in oracle cards
- [ ] Display slashing history in oracle details

**Contract Integration**:
- [ ] Call `register_oracle()` when creating oracle via admin UI
- [ ] Record resolutions on-chain via `record_resolution()`
- [ ] Execute slashing via `slash_oracle()` for incorrect predictions

### Oracle Service Integration (Priority 2)

**Oracle Service Tasks**:
- [ ] Import backend OracleResolution API client
- [ ] Auto-submit AI predictions to backend after consensus
- [ ] Sync provider weights with backend trust scores
- [ ] Trigger on OracleResolution creation events

**Backend Tasks**:
- [ ] Emit events when OracleResolution created
- [ ] Accept oracle service consensus submissions
- [ ] Update Oracle trust scores based on accuracy

---

## 📈 Metrics to Track

Once gaps are filled, track:

1. **On-Chain Oracle Reputation**
   - % of oracles registered on-chain
   - Average on-chain reputation score
   - Total staked amount
   - Total slashed amount

2. **Oracle Accuracy**
   - On-chain accuracy vs. off-chain accuracy delta
   - Slashing events per month
   - Reputation score improvements over time

3. **Multi-Oracle Consensus**
   - AI oracle usage rate
   - Consensus success rate
   - Average response time by provider

---

## 🎯 Success Criteria

**Phase 1 Complete When**:
- ✅ All oracles registered on-chain via `OracleRegistry`
- ✅ Reputation scores sourced from chain
- ✅ Frontend displays on-chain reputation data
- ✅ Oracle staking enforced for new registrations

**Phase 2 Complete When**:
- ✅ Automatic slashing for incorrect predictions
- ✅ Oracle service integrated with backend API
- ✅ AI oracle opinions auto-submitted to resolutions

**Phase 3 Complete When**:
- ✅ Early resolution UI functional
- ✅ Distribution tracking implemented
- ✅ All on-chain features have frontend/backend integration

---

## 💡 Quick Wins

These can be implemented quickly for immediate value:

1. **Display On-Chain Oracle Count** (2 hours)
   - Query `OracleRegistry.total_oracles` from chain
   - Compare with MongoDB oracle count
   - Display in admin dashboard

2. **Fetch Single Oracle On-Chain Reputation** (4 hours)
   - Add RPC call to get oracle reputation by address
   - Display in oracle details page
   - Show stake amount

3. **Link Oracle Service Logs to Backend** (6 hours)
   - Save oracle service predictions to MongoDB
   - Display AI oracle reasoning in admin UI
   - Track provider usage stats

---

## 📝 Notes

- Most contracts have corresponding frontend forms but lack deep integration
- Oracle system has parallel implementations (on-chain vs. off-chain)
- Event indexing is comprehensive but doesn't cover all contract events
- SEAL encryption well-integrated for comments but not fully leveraged for orders

**Last Updated**: 2025-11-17
**Analyzed By**: Claude Code Assistant
**Codebase Version**: claude/improve-game-graphs-ui-01VjX2ZmYuRcx7bb2Ak6DTeY
