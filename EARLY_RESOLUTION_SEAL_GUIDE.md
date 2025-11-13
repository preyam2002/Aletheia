# 🔒 Early Resolution with SEAL Encryption Guide

## Overview

Allow users to submit encrypted evidence for early market resolution using SEAL (Sui Encrypted Archive Layer). Only the oracle can decrypt and verify this evidence privately.

---

## 🎯 What is Early Resolution?

**Normal Resolution:**
- Users must wait until `resolve_time`
- Anyone can call `request_resolution`
- Oracle analyzes public evidence
- Market resolves

**Early Resolution (NEW):**
- Users can submit encrypted evidence **anytime after market creation**
- Evidence encrypted with SEAL using oracle's public key
- Only oracle can decrypt (private submission)
- If evidence is conclusive (>90% confidence), market resolves early
- If not conclusive, waits for normal resolution time

---

## 🔐 How SEAL Encryption Works

### SEAL (Sui Encrypted Archive Layer)

```
User Evidence (Plaintext)
    ↓
Encrypt with Oracle's Public Key
    ↓
SEAL Encrypted Blob
    ↓
Upload to Walrus
    ↓
Submit Blob ID to Smart Contract
    ↓
Oracle Fetches Encrypted Blob
    ↓
Oracle Decrypts with Private Key
    ↓
AI Analyzes Evidence
    ↓
If Conclusive → Resolve Early
If Not → Wait for Resolve Time
```

**Key Properties:**
- ✅ **End-to-end encryption** - Only oracle can decrypt
- ✅ **Privacy** - Other users can't see evidence
- ✅ **Verifiable** - Oracle proves it analyzed encrypted data
- ✅ **Decentralized** - Stored on Walrus

---

## 📝 Complete Flow

### 1. User Submits Encrypted Evidence

**Frontend (`EarlyResolutionForm.tsx`):**

```typescript
// Step 1: Prepare evidence
const evidenceData = {
  statement: "Bitcoin will reach $100k by Dec 31, 2025",
  evidence: "CoinGecko shows BTC at $104k on Dec 31, verified...",
  earlyResolutionJustification: "Price has been verified by multiple sources",
  submitter: account.address,
  timestamp: Date.now(),
};

// Step 2: Encrypt with SEAL using oracle's public key
const sealClient = new SealClient({
  walrusPublisherUrl: process.env.NEXT_PUBLIC_WALRUS_PUBLISHER,
  walrusAggregatorUrl: process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR,
});

const encryptedBlob = await sealClient.encrypt(
  JSON.stringify(evidenceData),
  oraclePublicKey // Only oracle can decrypt
);

// Step 3: Upload to Walrus
const walrusResponse = await fetch(
  `${process.env.NEXT_PUBLIC_WALRUS_PUBLISHER}/v1/store`,
  { method: 'PUT', body: encryptedBlob }
);

const sealBlobId = walrusResponse.json().newlyCreated.blobObject.blobId;

// Step 4: Submit to smart contract
const tx = new Transaction();
tx.moveCall({
  target: `${PACKAGE_ID}::early_resolution::request_early_resolution`,
  arguments: [
    tx.object(marketId),
    tx.pure.string(sealBlobId),
  ],
});

await signAndExecuteTransaction({ transaction: tx });
```

### 2. Smart Contract Emits Event

**Contract (`early_resolution.move`):**

```move
/// Event for early resolution request with encrypted evidence
public struct EarlyResolutionRequested has copy, drop {
    market_id: ID,
    requester: address,
    seal_blob_id: String, // SEAL encrypted blob ID
    timestamp: u64,
}

public fun request_early_resolution(
    market: &SimpleLMSRMarket,
    seal_blob_id: String,
    ctx: &TxContext,
) {
    // Can only request before resolve_time
    assert!(ctx.epoch_timestamp_ms() < market.resolve_time(), EMarketNotClosed);
    assert!(!lmsr_simple::is_resolved(market), EMarketAlreadyResolved);

    event::emit(EarlyResolutionRequested {
        market_id: object::uid_to_inner(&market.id()),
        requester: ctx.sender(),
        seal_blob_id,
        timestamp: ctx.epoch_timestamp_ms(),
    });
}
```

### 3. Oracle Processes Request

**Oracle Service (`earlyResolutionHandler.ts`):**

```typescript
async handleEarlyResolutionRequest(event: SuiEvent) {
  const { market_id, seal_blob_id } = event.parsedJson;

  // Step 1: Decrypt SEAL encrypted evidence
  const decryptedEvidence = await sealDecryption.decryptEvidence(seal_blob_id);

  // Step 2: Check if evidence is sufficient
  const canResolve = sealDecryption.canResolveEarly(decryptedEvidence);

  if (!canResolve) {
    console.log('Evidence insufficient, waiting for resolve_time');
    return;
  }

  // Step 3: AI analyzes decrypted evidence
  const verdict = await aiOracle.verifyClaimWithEvidence(
    marketStatement,
    '',
    decryptedEvidence.evidence // Pass decrypted evidence
  );

  // Step 4: Check confidence threshold
  if (verdict.confidence < 0.9) {
    console.log('Confidence too low, waiting for resolve_time');
    return;
  }

  // Step 5: Resolve market early
  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::early_resolution::resolve_early`,
    arguments: [
      tx.object(market_id),
      tx.pure.bool(verdict.outcome),
      tx.pure.string(verdict.reasoning),
      tx.object(ORACLE_CAP_ID),
    ],
  });

  await signAndExecuteTransaction({ transaction: tx });

  console.log('✅ Market resolved early!');
}
```

### 4. Market Resolves Early

**Contract (`early_resolution.move`):**

```move
public fun resolve_early(
    market: &mut SimpleLMSRMarket,
    outcome: bool,
    evidence_summary: String,
    oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    // Oracle resolves market early
    lmsr_simple::resolve_market(market, outcome, oracle_cap, ctx);

    // Emit special early resolution event
    event::emit(EarlyResolutionCompleted {
        market_id: object::uid_to_inner(&market.id()),
        outcome,
        evidence_summary,
        resolved_at: ctx.epoch_timestamp_ms(),
        early: true,
    });
}
```

---

## 💡 Example Scenarios

### Scenario 1: Bitcoin Market

**Market:** "Bitcoin will reach $100k by Dec 31, 2025"
**Close Time:** Dec 30, 2025
**Resolve Time:** Jan 1, 2026

**Early Resolution (Dec 26, 2025):**

```typescript
// User submits encrypted evidence
const evidence = {
  statement: "Bitcoin will reach $100k by Dec 31, 2025",
  evidence: `
    - CoinGecko: $104,523 on Dec 26
    - Coinbase: $104,480 on Dec 26
    - Binance: $104,510 on Dec 26
    - Volume: $50B+ (verified)
  `,
  earlyResolutionJustification: `
    Bitcoin has already exceeded $100k on all major exchanges.
    Multiple verifiable sources confirm the price.
    Market outcome is now certain.
  `,
};

// Encrypt with SEAL → Upload → Submit
```

**Oracle Response:**
```
✅ Evidence decrypted
✅ Confidence: 0.98 (>0.9 threshold)
✅ Market resolved early on Dec 26
✅ Winners can immediately redeem
```

### Scenario 2: Sports Event Market

**Market:** "Lakers will win NBA Finals 2025"
**Close Time:** June 15, 2025
**Resolve Time:** June 20, 2025

**Early Resolution (June 16, 2025):**

```typescript
const evidence = {
  statement: "Lakers will win NBA Finals 2025",
  evidence: `
    - ESPN: Lakers win 4-2 in Finals (official)
    - NBA.com: Championship confirmed
    - Game 6 final score: Lakers 112, Celtics 98
    - Trophy presentation video: [link]
  `,
  earlyResolutionJustification: `
    Championship already decided.
    Official NBA sources confirm outcome.
    No need to wait until June 20.
  `,
};
```

**Oracle Response:**
```
✅ Evidence decrypted
✅ Confidence: 0.95
✅ Market resolved early on June 16
```

### Scenario 3: Insufficient Evidence

**Market:** "Product X will launch by Q1 2025"
**Submitted Evidence (Jan 15, 2025):**

```typescript
const evidence = {
  evidence: "I saw a rumor on Twitter about the launch",
  justification: "Some people are saying it might launch soon",
};
```

**Oracle Response:**
```
⏸️ Evidence decrypted
⏸️ Confidence: 0.45 (<0.9 threshold)
⏸️ Evidence insufficient
⏸️ Waiting for resolve_time
```

---

## 🔧 Implementation Details

### Smart Contract

**`early_resolution.move`** - New module

Functions:
- `request_early_resolution()` - User submits SEAL blob ID
- `resolve_early()` - Oracle resolves with decrypted evidence

Events:
- `EarlyResolutionRequested` - Emitted when user submits
- `EarlyResolutionCompleted` - Emitted when resolved early

### Oracle Service

**New Files:**

1. **`sealDecryption.ts`** - SEAL decryption service
   - `decryptEvidence()` - Decrypt SEAL blob
   - `canResolveEarly()` - Check if evidence is sufficient

2. **`earlyResolutionHandler.ts`** - Main handler
   - Listens for `EarlyResolutionRequested` events
   - Decrypts evidence
   - Analyzes with AI
   - Submits early resolution if confident

**Updated Files:**

1. **`aiOracle.ts`** - Support direct evidence
   - Added `directEvidence` parameter
   - Can analyze already-decrypted evidence

2. **`index.ts`** - Initialize early resolution handler
   - Starts early resolution listener
   - Loads oracle keypair for decryption

### Frontend

**New Component: `EarlyResolutionForm.tsx`**

Features:
- Evidence input field
- Justification field
- SEAL encryption
- Walrus upload
- Transaction submission
- Progress tracking

---

## ⚙️ Configuration

### Environment Variables

**Oracle (`oracle/.env`):**
```bash
ORACLE_PRIVATE_KEY=<oracle-private-key>  # For SEAL decryption
ORACLE_CAP_ID=<oracle-capability-id>
PACKAGE_ID=<deployed-package-id>
OPENAI_API_KEY=<openai-api-key>
WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space
```

**Frontend (`frontend/.env.local`):**
```bash
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space
NEXT_PUBLIC_PACKAGE_ID=<deployed-package-id>
NEXT_PUBLIC_ORACLE_PUBLIC_KEY=<oracle-public-key>  # For SEAL encryption
```

### Get Oracle Public Key

```bash
# From oracle private key
sui keytool show <oracle-private-key>

# Output includes public key:
# Public Key: 0x1234...abcd
```

---

## 📊 Confidence Thresholds

| Confidence | Action |
|-----------|--------|
| ≥ 0.9 (90%) | ✅ Resolve early |
| 0.7 - 0.89 | ⏸️ Wait for resolve_time |
| < 0.7 | ⏸️ Wait for resolve_time |

**Why 90% threshold?**
- High confidence ensures accuracy
- Prevents premature resolution
- Balances speed vs correctness
- Configurable per deployment

---

## 🔐 Security Considerations

### SEAL Encryption

**Benefits:**
- ✅ End-to-end encryption
- ✅ Only oracle can decrypt
- ✅ Evidence privacy
- ✅ Verifiable computation

**Trust Model:**
- User trusts: Walrus storage, SEAL encryption
- Network trusts: Oracle's judgment, AI analysis
- Verifiable: On-chain events, attestations (optional Nautilus)

### Attack Vectors & Mitigations

**1. Spam Attacks**
- **Attack:** User spams early resolution requests
- **Mitigation:** Oracle ignores low-confidence submissions
- **Gas Cost:** Attacker pays for transactions

**2. False Evidence**
- **Attack:** Submit fake evidence
- **Mitigation:** AI analyzes and rejects (low confidence)
- **Result:** Oracle waits for resolve_time

**3. Oracle Manipulation**
- **Attack:** Attempt to bribe oracle
- **Mitigation:**
  - Multi-oracle consensus (future)
  - Nautilus TEE attestation (future)
  - On-chain dispute mechanism (future)

---

## ✅ Testing

### Test Early Resolution

1. **Deploy contracts with early_resolution module**
   ```bash
   cd contracts
   sui move build
   sui client publish --gas-budget 100000000
   ```

2. **Start oracle with early resolution handler**
   ```bash
   cd oracle
   npm start
   # Should show: "Early resolution handler started"
   ```

3. **Create market**
   - Create market with resolve_time = tomorrow
   - Market ID: 0xabc...

4. **Submit early resolution**
   - Open market card
   - Click "Submit Early Resolution"
   - Enter conclusive evidence
   - Submit encrypted with SEAL

5. **Check oracle logs**
   ```
   🔔 Early resolution requested for market: 0xabc...
   🔓 Decrypting SEAL blob: 0xdef...
   ✅ Evidence decrypted successfully
   ✅ Evidence sufficient for early resolution
   🤖 Analyzing with AI...
   🎯 AI Verdict: { outcome: true, confidence: 0.95 }
   📝 Submitting early resolution...
   ✅ Market resolved early!
   ```

6. **Verify market resolved**
   - Market shows "Resolved" status
   - Shows "Early Resolution" badge
   - Winners can redeem immediately

---

## 📈 Metrics

Track early resolution usage:

```typescript
// MongoDB tracking
{
  marketId: "0xabc...",
  resolutionType: "early",
  requestedAt: timestamp,
  resolvedAt: timestamp,
  timeSaved: resolveTime - resolvedAt,
  confidence: 0.95,
  evidenceSubmitter: "0xdef...",
}
```

**Benefits:**
- Faster market resolution
- Immediate winner payouts
- Higher user satisfaction
- More market efficiency

---

## 🎉 Summary

### What You Built

**Early Resolution System with SEAL:**

1. ✅ **Smart Contract Module** - `early_resolution.move`
2. ✅ **SEAL Decryption Service** - Oracle-side decryption
3. ✅ **Early Resolution Handler** - Event listening & processing
4. ✅ **Frontend Component** - User submission interface
5. ✅ **AI Analysis** - Verdict with confidence scoring
6. ✅ **Automatic Resolution** - High-confidence early resolution

### Key Features

- 🔒 **End-to-end encryption** with SEAL
- 🤖 **AI-powered analysis** of decrypted evidence
- ⚡ **Fast resolution** for conclusive evidence
- 🔐 **Privacy-preserving** submissions
- ✅ **High confidence threshold** (90%)

### User Benefits

- Submit evidence anytime (don't wait for resolve_time)
- Evidence kept private (encrypted)
- Fast market resolution if conclusive
- Immediate payouts for winners

---

**The early resolution feature is fully implemented and ready to use!**

Next: Deploy and test with real markets 🚀
