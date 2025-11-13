# Integration Status - Correct Usage

This document describes how Walrus, Seal, and Nautilus are correctly integrated into Aletheia.

## ✅ Walrus Integration (Decentralized Storage)

**What Walrus Does:** Decentralized blob storage for large files and data.

**Correct Usage in Aletheia:**
- Store encrypted evidence blobs
- Retrieve evidence for oracle verification
- Permanent, decentralized data availability

**Implementation:**

Frontend (`frontend/src/lib/walrus.ts`):
```typescript
// Upload to Walrus Publisher
PUT https://publisher.walrus-testnet.walrus.space/v1/blobs?epochs=5

// Retrieve from Walrus Aggregator
GET https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blob-id>
```

Oracle (`oracle/src/walrus.ts`):
```typescript
// Same endpoints - retrieve encrypted evidence
```

**Status:** ✅ Fully implemented with correct Testnet endpoints

**Configuration:**
```bash
# frontend/.env
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space

# oracle/.env
WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space
```

## ✅ Seal Integration (Identity-Based Encryption)

**What Seal Does:** Decentralized secrets management with on-chain access control.

**Correct Usage in Aletheia:**
- Encrypt evidence so only oracle can decrypt
- On-chain access policies via Sui Move
- Client-side encryption/decryption

**Flow:**
1. User creates market with sensitive evidence
2. **Evidence encrypted with Seal** (for oracle's Sui address)
3. Encrypted evidence uploaded to Walrus
4. Oracle retrieves encrypted evidence
5. **Oracle decrypts with Seal** (has permission via on-chain policy)
6. Oracle analyzes decrypted evidence
7. Oracle submits resolution

**Implementation:**

Frontend (`frontend/src/lib/seal.ts`):
```typescript
import { encrypt } from '@mysten/seal';

const encryptedData = await encrypt({
  data: evidenceText,
  recipient: oracleAddress,  // Only oracle can decrypt
  suiClient,
});
```

Oracle (`oracle/src/seal.ts`):
```typescript
import { decrypt } from '@mysten/seal';

const plaintext = await decrypt({
  ciphertext: encryptedData.ciphertext,
  suiClient,  // Checks on-chain policy
});
```

**Status:** ✅ Fully implemented with @mysten/seal SDK

**Configuration:**
```bash
# frontend/.env
NEXT_PUBLIC_ORACLE_ADDRESS=<oracle-sui-address>

# No additional config needed for oracle
# Seal uses on-chain policies via Sui
```

**Benefits:**
- Evidence hidden from public until oracle processes
- Prevents front-running based on evidence
- On-chain access control (trustless)
- Can extend to allow winners to verify after resolution

## 📋 Nautilus Integration (TEE-Based Oracles)

**What Nautilus Does:** Framework for verifiable off-chain computation in TEEs (AWS Nitro Enclaves).

**Correct Usage for Aletheia:**
- Run oracle code in AWS Nitro Enclave
- Generate cryptographic attestations
- Verify attestations on-chain before accepting results
- Trustless oracle with provable execution

**Current Status:** 📋 Documented architecture, not yet implemented

**Why Not Implemented:**
- Nautilus requires complete oracle rewrite (Rust/Go for TEE)
- Needs AWS infrastructure (EC2 with Nitro Enclaves)
- Requires Smart Contract changes for attestation verification
- Current Node.js oracle is sufficient for MVP/testing

**Migration Path:** See [NAUTILUS_INTEGRATION.md](./NAUTILUS_INTEGRATION.md)

**Current Oracle (Node.js):**
- Simple development/testing oracle
- Requires trust in operator
- Fast iteration and debugging
- Good for hackathon demos

**Future Oracle (Nautilus):**
- Production-grade security
- Cryptographic proof of execution
- Trustless operation
- Higher deployment complexity

## Summary of Changes

### What Was Wrong (Original)

| Component | Incorrect Assumption | Reality |
|-----------|---------------------|---------|
| Walrus | Used mock endpoints | Real testnet endpoints exist |
| Seal | Used for "attestations" | Actually for encryption |
| Nautilus | Used as "job scheduler" | Actually for TEE computation |

### What's Correct Now

| Component | Actual Purpose | Implementation Status |
|-----------|----------------|----------------------|
| **Walrus** | Decentralized blob storage | ✅ Fully implemented |
| **Seal** | Identity-based encryption | ✅ Fully implemented |
| **Nautilus** | TEE-based verifiable computation | 📋 Architecture documented |

## Current Architecture

```
┌─────────────────────────────────────────┐
│           User (Frontend)                │
│                                          │
│  1. Create market with evidence          │
│  2. Encrypt with Seal (oracle address)   │ ← Seal encryption
│  3. Upload to Walrus                     │ ← Walrus storage
│  4. Store blob ID on Sui                 │
└──────────────────┬───────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────┐
│        Sui Blockchain (Contracts)         │
│                                           │
│  - Market with encrypted evidence ID      │
│  - Staking pools (YES/NO)                 │
│  - Resolution state                       │
│  - Access control policies                │ ← Seal policies
└──────────────────┬────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────┐
│         Oracle (Node.js Service)          │
│                                           │
│  1. Listen for resolution requests        │
│  2. Fetch encrypted evidence from Walrus  │ ← Walrus retrieval
│  3. Decrypt with Seal                     │ ← Seal decryption
│  4. Analyze with AI (OpenAI)              │
│  5. Submit resolution to Sui              │
└───────────────────────────────────────────┘

Future: Nautilus TEE Oracle
┌───────────────────────────────────────────┐
│     AWS Nitro Enclave (Nautilus)          │
│                                            │
│  - Verifiable computation                  │
│  - Generate attestations                   │
│  - Cryptographic proofs                    │
│  - Submit with attestation to Sui          │
└────────────────────────────────────────────┘
```

## Installation Requirements

```bash
# Frontend
cd frontend
npm install @mysten/seal @mysten/sui @mysten/dapp-kit

# Oracle
cd oracle
npm install @mysten/seal @mysten/sui openai
```

## Testing the Integration

### 1. Walrus Storage
```bash
# Test upload
curl -X PUT "https://publisher.walrus-testnet.walrus.space/v1/blobs" \
  -d "test data"

# Test retrieve (use blob ID from upload response)
curl "https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blob-id>"
```

### 2. Seal Encryption
```typescript
// Test encryption (in frontend)
const encrypted = await encryptEvidence(
  "secret evidence",
  oracleAddress,
  suiClient
);

// Test decryption (in oracle)
const decrypted = await decryptEvidence(encrypted, suiClient);
```

### 3. End-to-End Flow
1. Create market with evidence → Evidence encrypted with Seal
2. Evidence uploaded to Walrus → Returns blob ID
3. Blob ID stored on-chain
4. Oracle fetches from Walrus → Gets encrypted blob
5. Oracle decrypts with Seal → Gets plaintext
6. Oracle analyzes and resolves

## No Mock Data Policy

✅ **All integrations use real APIs:**
- Walrus: Real testnet endpoints
- Seal: Real @mysten/seal SDK
- No fallbacks or fake data
- Clear errors if APIs unavailable

## Production Checklist

- [x] Walrus testnet integration
- [x] Seal encryption/decryption
- [x] Oracle decrypts evidence
- [x] AI analyzes decrypted data
- [ ] Walrus mainnet (when available)
- [ ] Seal access policies in Move contracts
- [ ] Nautilus TEE oracle (optional, for trustless)
- [ ] Attestation verification on-chain

## Resources

- [Walrus Documentation](https://docs.wal.app)
- [Seal Documentation](https://seal-docs.wal.app)
- [Nautilus Documentation](https://docs.sui.io/concepts/cryptography/nautilus)
- [Walrus Testnet Endpoints](https://docs.wal.app/usage/web-api.html)
- [@mysten/seal NPM Package](https://www.npmjs.com/package/@mysten/seal)
