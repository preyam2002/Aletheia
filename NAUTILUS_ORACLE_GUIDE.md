# Nautilus TEE Oracle Implementation Guide

## 🔐 Overview

This guide explains how the oracle system works with optional Nautilus TEE (Trusted Execution Environment) attestation for secure, verifiable market resolution.

## ✅ Current Implementation (AI Oracle)

### How It Works Now

1. **Resolution Request**

   - User calls `lmsr_simple::request_resolution(market_id)`
   - Event emitted: `ResolutionRequested { market_id, statement, walrus_cid }`

2. **Oracle Listens**

   - Oracle service (TypeScript) subscribes to events
   - Receives resolution request

3. **Evidence Fetching**

   - Oracle fetches evidence from Walrus using `walrus_cid`
   - Evidence contains: statement, category, evidence text, creator

4. **AI Analysis** (`/oracle/src/aiOracle.ts`)

   ```typescript
   const verdict = await aiOracle.verifyClaimWithEvidence(
     claim,           // "Bitcoin will reach $100k by Dec 31, 2025"
     evidenceCid      // Walrus blob ID
   );

   // Returns:
   {
     outcome: true/false,
     confidence: 0.0-1.0,
     reasoning: "explanation"
   }
   ```

5. **Market Resolution**
   - Oracle calls `lmsr_simple::resolve_market(market_id, outcome, oracle_cap)`
   - Market marked as resolved
   - Winners can redeem shares

### AI Oracle Logic

The OpenAI GPT-4 model analyzes:

- **Claim**: The market statement
- **Evidence**: Supporting data from Walrus
- **Context**: Market rules and resolution criteria

Example prompt:

```
You are an objective truth verification AI. Analyze the following claim and evidence,
then determine if the claim is TRUE or FALSE.

CLAIM: Bitcoin will reach $100k by Dec 31, 2025

EVIDENCE: {
  "source": "CoinGecko API",
  "date": "2025-12-31",
  "btc_price": "$104,523",
  "verification": "Verified via multiple exchanges"
}

Respond in JSON format:
{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}
```

## 🔒 Nautilus TEE Enhancement (Optional)

### What is Nautilus?

Nautilus enables **trusted oracle execution** using AWS Nitro Enclaves:

- **Off-chain computation** in isolated TEE
- **Cryptographic attestation** proves integrity
- **On-chain verification** before accepting results

### Why Use Nautilus?

| Without Nautilus        | With Nautilus TEE             |
| ----------------------- | ----------------------------- |
| Trust oracle operator   | Trust hardware + cryptography |
| No proof of computation | Attestation proof             |
| Centralized trust       | Verifiable trust              |
| Can be manipulated      | Tamper-resistant              |

### Implementation Architecture

```
┌─────────────────────┐
│  Resolution Request │
│   (On-chain event)  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Oracle Service     │
│  (Node.js)          │
│  - Event listener   │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  AWS Nitro Enclave  │◄─── Nautilus TEE
│  (Isolated VM)      │
│  - Fetch from Walrus│
│  - Run AI analysis  │
│  - Generate verdict │
│  - Create attestation│
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Smart Contract     │
│  - Verify attestation│
│  - Accept verdict   │
│  - Resolve market   │
└─────────────────────┘
```

### Enhanced Contract

```move
/// Nautilus-enhanced resolution
public struct AttestationProof has copy, drop, store {
    enclave_measurements: vector<u8>,
    signature: vector<u8>,
    timestamp: u64,
}

public fun resolve_market_with_attestation(
    market: &mut SimpleLMSRMarket,
    outcome: bool,
    attestation: AttestationProof,
    _oracle_cap: &OracleCapability,
    ctx: &mut TxContext,
) {
    // Verify Nautilus attestation
    assert!(verify_nitro_attestation(&attestation), EInvalidAttestation);

    // Check attestation is recent (< 5 minutes old)
    let current_time = ctx.epoch_timestamp_ms();
    assert!(current_time - attestation.timestamp < 300_000, EAttestationExpired);

    // Resolve market
    market.is_resolved = true;
    market.outcome = option::some(outcome);

    // Store attestation proof
    event::emit(MarketResolvedWithAttestation {
        market_id: object::uid_to_inner(&market.id),
        outcome,
        attestation_signature: attestation.signature,
    });
}

/// Verify AWS Nitro Enclave attestation
fun verify_nitro_attestation(attestation: &AttestationProof): bool {
    // Use sui::nitro_attestation module
    let is_valid = nitro_attestation::verify_attestation(
        attestation.enclave_measurements,
        attestation.signature,
    );

    is_valid
}
```

### Oracle Service with Nautilus

```typescript
// /oracle/src/nautilusOracle.ts

import { NitroAttestation } from "@mysten/sui/nitro";

export class NautilusOracleService {
  async resolveWithAttestation(
    marketId: string,
    claim: string,
    evidenceCid: string
  ) {
    // 1. Fetch evidence from Walrus (inside TEE)
    const evidence = await this.walrus.retrieve(evidenceCid);

    // 2. Run AI analysis (inside TEE)
    const verdict = await this.analyzeInTEE(claim, evidence);

    // 3. Generate Nitro Enclave attestation
    const attestation = await this.generateAttestation({
      marketId,
      verdict,
      timestamp: Date.now(),
    });

    // 4. Submit to blockchain with attestation
    const tx = new Transaction();

    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_simple::resolve_market_with_attestation`,
      arguments: [
        tx.object(marketId),
        tx.pure.bool(verdict.outcome),
        tx.pure.object({
          enclave_measurements: attestation.measurements,
          signature: attestation.signature,
          timestamp: attestation.timestamp,
        }),
        tx.object(ORACLE_CAP_ID),
      ],
    });

    return await this.client.signAndExecuteTransaction({
      signer: this.keypair,
      transaction: tx,
    });
  }

  private async analyzeInTEE(claim: string, evidence: any) {
    // This runs inside AWS Nitro Enclave
    // The enclave generates cryptographic proof that:
    // 1. This exact code ran
    // 2. On this exact evidence
    // 3. At this exact time

    const prompt = `
You are an objective truth verification AI running in a secure enclave.
Analyze the claim and evidence, then determine if the claim is TRUE or FALSE.

CLAIM: ${claim}
EVIDENCE: ${JSON.stringify(evidence)}

Respond in JSON format:
{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}
`;

    const response = await this.openai.chat.completions.create({
      model: "gpt-4-turbo-preview",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    });

    return JSON.parse(response.choices[0].message.content);
  }

  private async generateAttestation(data: any): Promise<Attestation> {
    // Generate AWS Nitro Enclave attestation
    // This proves the computation happened in the TEE

    const attestationDoc = await nitroEnclaveGetAttestationDocument();

    return {
      measurements: attestationDoc.pcrs,
      signature: attestationDoc.signature,
      timestamp: data.timestamp,
    };
  }
}
```

## 🔧 Setup Instructions

### Current Setup (AI Oracle - No TEE)

**Already implemented and works!**

1. Configure oracle service:

```bash
cd oracle
cp .env.example .env

# Edit .env
OPENAI_API_KEY=sk-...
ORACLE_PRIVATE_KEY=suiprivkey...
ORACLE_CAP_ID=0x...
PACKAGE_ID=0x...
```

2. Start oracle:

```bash
npm run build
npm start
```

3. Oracle automatically:
   - Listens for resolution requests
   - Fetches evidence from Walrus
   - Analyzes with OpenAI GPT-4
   - Submits resolution to blockchain

### Enhanced Setup (with Nautilus TEE)

**Optional enhancement for production:**

1. **Setup AWS Nitro Enclave**

```bash
# Launch EC2 instance with Nitro Enclaves enabled
aws ec2 run-instances \
  --instance-type c5.xlarge \
  --enclave-options 'Enabled=true' \
  ...

# Install Nitro CLI
amazon-linux-extras install aws-nitro-enclaves-cli

# Build enclave image
# AWS Nitro Enclaves require Docker for the build process
nitro-cli build-enclave \
  --docker-uri oracle:latest \
  --output-file oracle.eif
```

2. **Configure Enclave**

```json
{
  "cpu_count": 2,
  "memory_mib": 512,
  "docker_image": "oracle:latest",  # Required for AWS Nitro Enclaves
  "enclave_cid": 16
}
```

3. **Run Oracle in Enclave**

```bash
# Start enclave
nitro-cli run-enclave \
  --eif-path oracle.eif \
  --cpu-count 2 \
  --memory 512

# Check attestation
nitro-cli describe-enclaves
```

4. **Update Smart Contract**

Deploy enhanced contract with attestation verification:

```bash
sui move build
sui client publish --gas-budget 100000000
```

## 🎯 Resolution Flow Comparison

### Standard AI Oracle (Current)

```
User → Request Resolution
  ↓
Oracle Service (Node.js)
  ↓
Fetch from Walrus
  ↓
OpenAI Analysis
  ↓
Submit Resolution → ✅ Market Resolved
```

**Trust Model**: Trust oracle operator + OpenAI

### Nautilus TEE Oracle (Enhanced)

```
User → Request Resolution
  ↓
Oracle Service (Node.js)
  ↓
AWS Nitro Enclave (TEE)
  ├─ Fetch from Walrus
  ├─ OpenAI Analysis
  └─ Generate Attestation ✓
  ↓
Smart Contract
  ├─ Verify Attestation ✓
  └─ Check Enclave Measurements ✓
  ↓
Submit Resolution → ✅ Market Resolved
```

**Trust Model**: Trust hardware (AWS Nitro) + cryptographic proof

## ✅ What's Implemented

- ✅ Event listener for resolution requests
- ✅ Walrus evidence fetching
- ✅ OpenAI GPT-4 analysis
- ✅ Verdict generation (outcome + confidence + reasoning)
- ✅ Market resolution transaction
- ✅ Oracle capability verification

## 🔲 Optional Enhancements

- ⬜ Nautilus TEE attestation
- ⬜ On-chain attestation verification
- ⬜ Multi-oracle consensus
- ⬜ Dispute mechanism
- ⬜ Admin override for edge cases

## 🧪 Testing

### Test AI Oracle (Current)

1. Create market with evidence
2. Wait for resolve_time
3. Call `request_resolution`
4. Oracle automatically:
   - Fetches evidence
   - Analyzes claim
   - Resolves market

Example test:

```typescript
// Create market
const tx = new Transaction();
tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::create_market`,
  arguments: [
    tx.pure.string("Test claim for AI oracle"),
    tx.pure.u64(Date.now() + 1000), // Close in 1 second
    tx.pure.u64(Date.now() + 2000), // Resolve in 2 seconds
    tx.pure.string(evidenceBlobId),
    tx.pure.u64(1000),
    fundingCoin,
  ],
});

// Wait 2 seconds
await new Promise((resolve) => setTimeout(resolve, 2000));

// Request resolution
const resolutionTx = new Transaction();
resolutionTx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::request_resolution`,
  arguments: [tx.object(marketId)],
});

// Oracle automatically processes and resolves
```

## 📝 Summary

### Current Implementation ✅

The AI oracle is **fully functional** and does exactly what you described:

1. ✅ Fetches market info from Sui blockchain
2. ✅ Fetches evidence from Walrus
3. ✅ Uses AI (OpenAI GPT-4) to analyze claim vs evidence
4. ✅ Makes a decision (outcome + confidence + reasoning)
5. ✅ Resolves the market on-chain

### Nautilus Enhancement 🔒

Nautilus TEE attestation adds:

- Cryptographic proof of computation
- Hardware-based trust
- Tamper-resistant execution
- Verifiable oracle results

**Recommendation**:

- Use current AI oracle for testnet/MVP
- Add Nautilus for mainnet/production
- Both use the same AI analysis logic

---

**The oracle already works as you described!** It fetches from Walrus, analyzes with AI, and resolves markets. Nautilus is an optional security enhancement.
