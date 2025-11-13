# Sui Tech Stack Integration Guide

This document explains how to use Sui, Walrus, Seal, and Nautilus in the Aletheia prediction market project. Each technology serves a specific role in building a verifiable, decentralized truth verification system.

---

## 1. Sui Blockchain

### What It Is

Sui is a high-performance, permissionless blockchain that serves as the foundational layer for the Aletheia project. It provides:

- **High Throughput**: Parallel transaction execution for fast market operations
- **Move Language**: Type-safe smart contracts for market logic
- **On-Chain Coordination**: Manages market state, stakes, and resolutions

### How We Use It in Aletheia

#### Smart Contract Functions

Our Move contracts on Sui handle:

- `create_market()` - Creates a new prediction market with statement, category, timestamps, and Walrus CID
- `stake_on_market()` - Allows users to stake SUI on YES or NO
- `request_resolution()` - Triggers the oracle resolution process
- `resolve_market()` - Oracle submits final verdict using ResolutionCap
- `claim_rewards()` - Winners claim their rewards using ticket IDs

#### Key Concepts

- **Objects**: Markets, stakes, and tickets are Sui objects stored on-chain
- **Events**: Contract emits events for frontend and oracle to listen to
- **Capabilities**: `ResolutionCap` ensures only the oracle can resolve markets
- **Pool Model**: Simple ratio-based odds: `odds = yes_pool / (yes_pool + no_pool)`

#### Integration Points

```typescript
// Frontend: Connect to Sui network
import { SuiClient, getFullnodeUrl } from "@mysten/sui.js/client";

const client = new SuiClient({ url: getFullnodeUrl("testnet") });

// Listen to contract events
client.subscribeEvent({
  filter: { MoveModule: { package: MARKET_PACKAGE_ID } },
  onMessage: (event) => {
    // Handle market events (stakes, resolutions)
  },
});
```

#### Setup

1. Install Sui CLI: `cargo install --locked --git https://github.com/MystenLabs/sui.git --branch devnet sui`
2. Initialize wallet: `sui client new-address ed25519`
3. Deploy contracts: `sui client publish --gas-budget 100000000`
4. Get package ID and update frontend/oracle configs

---

## 2. Walrus (Decentralized Storage)

### What It Is

Walrus is a decentralized storage protocol that transforms data into verifiable on-chain assets. It provides:

- **Decentralized Storage**: Data distributed across multiple nodes
- **Content IDs (CIDs)**: Cryptographic identifiers for stored content
- **High Availability**: Erasure coding ensures data survives node failures
- **Cost Efficiency**: Storage costs ~5x the data size

### How We Use It in Aletheia

#### Storage Use Cases

1. **Claim Metadata**: Store market statements, categories, timestamps, submitter info
2. **Evidence Files**: Upload text, images, documents as supporting evidence
3. **Oracle Results**: Store AI verification logs, confidence scores, reasoning

#### Workflow

```
User uploads evidence → Walrus API → Returns CID → Store CID on-chain
Oracle needs evidence → Read CID from contract → Fetch from Walrus → Process
```

#### Integration Example

```typescript
// oracle/src/walrus.ts
import { WalrusClient } from "@mysten/walrus";

const walrus = new WalrusClient({
  url: process.env.WALRUS_RPC_URL || "https://walrus.testnet.sui.io",
});

// Upload evidence
async function uploadEvidence(file: File): Promise<string> {
  const cid = await walrus.upload(file);
  return cid; // Store this CID in create_market() call
}

// Retrieve evidence
async function getEvidence(cid: string): Promise<Blob> {
  return await walrus.get(cid);
}
```

#### Frontend Integration

```typescript
// frontend/src/components/CreateMarketForm.tsx
async function handleEvidenceUpload(file: File) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/walrus/upload", {
    method: "POST",
    body: formData,
  });

  const { cid } = await response.json();
  // Use CID in create_market() transaction
}
```

#### Key Points

- **CIDs are immutable**: Same content = same CID (content-addressed)
- **Store CIDs on-chain**: Reference Walrus content from Sui contracts
- **Retrieve by CID**: Use CID to fetch content from any Walrus node
- **Evidence verification**: CID proves content hasn't changed

---

## 3. Seal (Attestations & Provenance)

### What It Is

Seal is a decentralized secrets management system that provides:

- **Attestations**: Cryptographic proofs of who/when/what
- **Identity-Based Encryption**: Access control via on-chain policies
- **Provenance Tracking**: Verifiable chain of custody for data

### How We Use It in Aletheia

#### Attestation Use Cases

1. **Claim Creation**: Prove who created the claim and when
2. **Evidence Authenticity**: Verify evidence hasn't been tampered with
3. **Oracle Resolution**: Signed verdict from the oracle with proof

#### Workflow

```
Create claim → Generate Seal attestation → Store attestation_id on-chain
Oracle resolves → Generate signed attestation → Submit with resolution
```

#### Integration Example

```typescript
// oracle/src/seal.ts
import { SealClient } from "@mysten/seal";

const seal = new SealClient({
  url: process.env.SEAL_RPC_URL || "https://seal.testnet.sui.io",
});

// Create attestation for claim
async function attestClaim(claimData: {
  statement: string;
  submitter: string;
  timestamp: number;
}): Promise<string> {
  const attestation = await seal.createAttestation({
    data: claimData,
    signer: oracleKeypair,
  });
  return attestation.id; // Store in create_market()
}

// Verify attestation
async function verifyAttestation(attestationId: string) {
  const attestation = await seal.getAttestation(attestationId);
  return await seal.verify(attestation);
}
```

#### Smart Contract Integration

```move
// contracts/sources/market.move
public entry fun create_market(
    statement: vector<u8>,
    walrus_cid: vector<u8>,
    seal_attestation_id: vector<u8>, // Store this
    ctx: &mut TxContext
) {
    // Verify attestation exists and is valid
    // Store attestation_id with market
}
```

#### Key Points

- **Attestations are on-chain**: Seal attestations are Sui objects
- **Provenance chain**: Each attestation links to previous ones
- **Optional encryption**: Can encrypt evidence for "pay-to-view" scenarios
- **Oracle signing**: Resolution attestations prove oracle authorized the verdict

---

## 4. Nautilus (Oracle Automation & TEE)

### What It Is

Nautilus is a framework for secure, verifiable off-chain computation on Sui:

- **Trusted Execution Environment (TEE)**: Secure enclave for sensitive operations
- **Off-Chain Computation**: Run AI models and complex logic off-chain
- **On-Chain Verification**: Cryptographic proofs verify computation integrity
- **Automation**: Schedule and trigger oracle jobs automatically

### How We Use It in Aletheia

#### Oracle Architecture

```
Market reaches resolve_time → Nautilus triggers oracle job
→ Fetch claim + evidence from Walrus
→ Run AI verification in TEE
→ Generate attestation via Seal
→ Submit resolution to Sui contract
```

#### Integration Example

```typescript
// oracle/src/aiOracle.ts
import { NautilusClient } from "@mysten/nautilus";

// Nautilus handles TEE setup and attestation
const nautilus = new NautilusClient({
  teeType: "aws-nitro", // AWS Nitro Enclaves
  enclaveImage: process.env.ENCLAVE_IMAGE_URI,
});

// Oracle job runs in TEE
async function resolveMarket(marketId: string) {
  // 1. Fetch market data from Sui
  const market = await suiClient.getObject({ id: marketId });
  const walrusCid = market.data.content.fields.walrus_cid;

  // 2. Fetch evidence from Walrus
  const evidence = await walrus.get(walrusCid);

  // 3. Run AI verification in TEE
  const result = await nautilus.runInTEE(async () => {
    return await aiModel.verifyTruth(evidence);
  });

  // 4. Generate Seal attestation
  const attestation = await seal.createAttestation({
    data: { verdict: result.verdict, confidence: result.confidence },
    signer: oracleKeypair,
  });

  // 5. Submit to Sui contract
  await suiClient.transactionBlock({
    transactions: [
      {
        kind: "moveCall",
        target: `${MARKET_PACKAGE_ID}::market::resolve_market`,
        arguments: [marketId, result.verdict, attestation.id],
      },
    ],
  });
}
```

#### Event Listener

```typescript
// oracle/src/eventListener.ts
// Listen for ResolutionRequested events
suiClient.subscribeEvent({
  filter: {
    MoveModule: {
      package: MARKET_PACKAGE_ID,
      module: "market",
      event: "ResolutionRequested",
    },
  },
  onMessage: async (event) => {
    const marketId = event.parsedJson.market_id;
    await resolveMarket(marketId);
  },
});
```

#### TEE Setup (AWS Nitro Enclaves)

```dockerfile
# Dockerfile for Nautilus enclave
# Required for AWS Nitro Enclaves build process
FROM python:3.11-slim

# Install AI model dependencies
RUN pip install transformers torch

# Copy oracle code
COPY src/ /app/
WORKDIR /app

# Nautilus will build this into an enclave image
CMD ["python", "aiOracle.py"]
```

#### Key Points

- **TEE provides security**: Oracle code runs in isolated, attested environment
- **Automated scheduling**: Nautilus can schedule jobs based on `resolve_time`
- **Verifiable results**: TEE attestations prove computation integrity
- **Hybrid architecture**: Off-chain AI, on-chain verification

---

## Integration Flow: Complete Example

### 1. User Creates Market

```
Frontend → Upload evidence to Walrus → Get CID
        → Create Seal attestation → Get attestation_id
        → Call create_market(statement, category, walrus_cid, seal_attestation_id)
        → Sui contract stores market object
```

### 2. Users Stake

```
Frontend → Call stake_on_market(market_id, side, amount)
        → Sui contract updates pools and emits StakeEvent
        → Frontend updates odds in real-time
```

### 3. Resolution Time Arrives

```
Nautilus → Detects resolve_time reached
         → Triggers oracle job in TEE
         → Fetches market data from Sui
         → Retrieves evidence from Walrus (using CID)
         → Runs AI verification
         → Creates Seal attestation for result
         → Calls resolve_market() with verdict
```

### 4. Users Claim Rewards

```
Frontend → User calls claim_rewards(ticket_id)
        → Sui contract verifies ticket and transfers SUI
```

---

## Environment Variables

```bash
# .env
SUI_NETWORK=testnet
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
MARKET_PACKAGE_ID=0x...

WALRUS_RPC_URL=https://walrus.testnet.sui.io
WALRUS_API_KEY=...

SEAL_RPC_URL=https://seal.testnet.sui.io
SEAL_API_KEY=...

NAUTILUS_TEE_TYPE=aws-nitro
NAUTILUS_ENCLAVE_IMAGE=...
ORACLE_PRIVATE_KEY=...

AI_MODEL_API_KEY=...
```

---

## Resources

- **Sui Docs**: https://docs.sui.io/
- **Walrus Docs**: https://docs.wal.app/
- **Seal Docs**: https://seal-docs.wal.app/
- **Nautilus Docs**: https://docs.sui.io/concepts/cryptography/nautilus
- **Sui SDK**: `@mysten/sui.js`
- **Move Language**: https://move-language.github.io/move/

---

## Common Patterns

### Pattern 1: Store-Then-Reference

Always upload to Walrus first, get CID, then store CID on-chain. Never store large data directly on-chain.

### Pattern 2: Attest-Then-Store

Create Seal attestation before storing data. This proves provenance from the start.

### Pattern 3: Listen-Then-Act

Oracle listens to Sui events, then acts. Don't poll - use subscriptions.

### Pattern 4: Verify-Then-Trust

Always verify Seal attestations and TEE proofs before trusting data or computations.

---

## Troubleshooting

**Issue**: Can't connect to Sui network

- Check `SUI_RPC_URL` is correct for your network (testnet/devnet/mainnet)
- Verify network is accessible: `curl $SUI_RPC_URL`

**Issue**: Walrus upload fails

- Check file size limits
- Verify `WALRUS_RPC_URL` is correct
- Ensure API key is set if required

**Issue**: Seal attestation verification fails

- Verify attestation ID exists on-chain
- Check signer public key matches expected oracle key
- Ensure attestation hasn't expired (if TTL set)

**Issue**: Nautilus TEE not starting

- Verify AWS Nitro Enclaves are enabled
- Check enclave image URI is accessible
- Review TEE attestation logs


