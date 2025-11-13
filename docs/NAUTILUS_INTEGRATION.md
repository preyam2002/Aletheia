# Nautilus Integration Guide

## What is Nautilus?

Nautilus is a framework for **secure and verifiable off-chain computation on Sui**. It enables oracle services to run inside Trusted Execution Environments (TEEs), specifically AWS Nitro Enclaves, providing cryptographic proof that the oracle executed correctly.

## Why Use Nautilus for Oracles?

Traditional oracles (like our current Node.js service) require users to trust the operator. Nautilus eliminates this trust requirement by:

1. **Running oracle code in a TEE** (AWS Nitro Enclave)
2. **Generating cryptographic attestations** proving the code executed correctly
3. **Verifying attestations on-chain** before accepting oracle results
4. **Ensuring tamper-proof execution** - even the oracle operator can't manipulate results

## Current Oracle vs. Nautilus Oracle

### Current Implementation (Development/Testing)
```
┌─────────────────┐
│   Node.js       │
│   Oracle        │  ← Can be manipulated by operator
│   Service       │  ← No cryptographic proof
└─────────────────┘
        ↓
   Sui Blockchain
```

**Characteristics:**
- Runs as regular Node.js process
- No verifiable execution
- Operator must be trusted
- Good for development and testing
- Simple to deploy and debug

### Nautilus Oracle (Production)
```
┌─────────────────────────────┐
│   AWS Nitro Enclave (TEE)   │
│   ┌───────────────────┐     │
│   │  Oracle Code      │     │  ← Isolated execution
│   │  (Rust/Go)        │     │  ← Generates attestations
│   └───────────────────┘     │
└─────────────────────────────┘
            ↓
    Attestation Document
            ↓
┌─────────────────────────────┐
│   Sui Smart Contract        │
│   Verifies Attestation      │  ← Cryptographic verification
│   Accepts Oracle Result     │  ← Trustless
└─────────────────────────────┘
```

**Characteristics:**
- Runs in hardware-isolated enclave
- Generates cryptographic attestations
- On-chain verification of execution
- No trust required in operator
- Production-grade security

## Integration Requirements

### 1. Infrastructure

**AWS Nitro Enclave Setup:**
- EC2 instance with Nitro Enclave support
- Enclave image with oracle code
- KMS for key management (optional)

**Reproducible Build:**
- Deterministic build process
- Public verification of enclave image
- Hash matching for attestation validation

### 2. Oracle Code Changes

The oracle must be rewritten for TEE execution:

**Current (Node.js/TypeScript):**
```typescript
// oracle/src/index.ts
const aiOracle = new AIOracleService(suiClient);
const verdict = await aiOracle.verifyClaimWithEvidence(...);
```

**Nautilus (Rust/Go in TEE):**
```rust
// Runs inside AWS Nitro Enclave
fn verify_claim(claim: &str, evidence_blob_id: &str) -> VerificationResult {
    // 1. Retrieve encrypted evidence from Walrus
    // 2. Decrypt with Seal
    // 3. Run AI verification
    // 4. Generate attestation
    // 5. Return signed result
}
```

### 3. Smart Contract Changes

Add attestation verification to the Move contract:

**Current:**
```move
public entry fun resolve_market(
    market: &mut Market,
    outcome: bool,
    _oracle_cap: &OracleCapability,
    ctx: &TxContext
)
```

**With Nautilus:**
```move
public entry fun resolve_market(
    market: &mut Market,
    outcome: bool,
    attestation_document: vector<u8>,  // TEE attestation
    signature: vector<u8>,              // Signed result
    _oracle_cap: &OracleCapability,
    ctx: &TxContext
) {
    // Verify attestation came from correct enclave
    assert!(verify_nitro_attestation(attestation_document), EInvalidAttestation);

    // Verify signature matches expected enclave
    assert!(verify_enclave_signature(signature, outcome), EInvalidSignature);

    // Proceed with resolution
    market.is_resolved = true;
    market.outcome = option::some(outcome);
}
```

## Implementation Steps

### Phase 1: Current Oracle (✅ Complete)
- [x] Node.js oracle service
- [x] AI verification with OpenAI
- [x] Seal-encrypted evidence
- [x] Basic resolution submission

**Status:** Functional for development and testing

### Phase 2: Nautilus Oracle (Future)

#### Step 1: Prepare Oracle Code
1. Rewrite oracle in Rust or Go (TEE-compatible languages)
2. Integrate Walrus client for evidence retrieval
3. Integrate Seal decryption
4. Add OpenAI API calls (via HTTPS from enclave)
5. Generate attestation documents

#### Step 2: Build Enclave Image
1. Create Dockerfile for enclave (required for AWS Nitro Enclaves)
2. Set up reproducible build process
3. Generate enclave image file (.eif)
4. Publish image hash for verification

#### Step 3: Deploy to AWS
1. Launch EC2 with Nitro Enclave support
2. Load enclave image
3. Configure networking (enclave communicates via vsock)
4. Test attestation generation

#### Step 4: Update Smart Contracts
1. Add attestation verification logic
2. Verify AWS Nitro signatures on-chain
3. Check enclave measurements match expected values
4. Deploy updated contracts

#### Step 5: End-to-End Testing
1. Submit resolution request
2. Enclave processes and generates attestation
3. Submit attestation + result on-chain
4. Contract verifies and accepts

## Code Structure (Nautilus Oracle)

```
nautilus-oracle/
├── Dockerfile.enclave       # Enclave build configuration (required for AWS Nitro Enclaves)
├── Cargo.toml               # Rust dependencies
├── src/
│   ├── main.rs             # Enclave entry point
│   ├── walrus.rs           # Walrus client
│   ├── seal.rs             # Seal decryption
│   ├── ai_client.rs        # OpenAI API client
│   ├── attestation.rs      # Generate attestations
│   └── resolution.rs       # Submit to Sui
├── build.sh                # Reproducible build script
└── README.md               # Deployment guide
```

## Security Considerations

### Attestation Verification
- Verify PCR (Platform Configuration Register) values
- Check enclave measurements match expected hash
- Validate AWS signature chain
- Ensure timestamp freshness

### Key Management
- Oracle signing keys generated in enclave
- Keys never leave TEE
- Optionally backed up with AWS KMS
- Rotation policy for compromised keys

### Network Security
- Enclave communicates via vsock (parent instance)
- Parent instance handles external API calls
- TLS for all external communication
- Rate limiting on resolution submissions

## Migration Path

### Option 1: Hybrid Approach
- Keep Node.js oracle for development
- Deploy Nautilus oracle for mainnet
- Contracts accept both (with different security levels)

### Option 2: Full Migration
- Deprecate Node.js oracle
- Require Nautilus attestations on mainnet
- Higher security but more complex deployment

### Option 3: Progressive Rollout
1. Deploy Nautilus oracle alongside Node.js
2. Test in parallel on testnet
3. Gradually shift mainnet markets to Nautilus
4. Retire Node.js oracle after confidence established

## Resources

- [Nautilus Documentation](https://docs.sui.io/concepts/cryptography/nautilus)
- [Nautilus Design](https://docs.sui.io/concepts/cryptography/nautilus/nautilus-design)
- [GitHub: MystenLabs/nautilus](https://github.com/MystenLabs/nautilus)
- [AWS Nitro Enclaves](https://aws.amazon.com/ec2/nitro/nitro-enclaves/)
- [Attestation Document Specification](https://docs.aws.amazon.com/enclaves/latest/user/verify-root.html)

## Current Status

**For Aletheia MVP:**
- Using Node.js oracle (trustful, simple)
- Suitable for hackathon demos and testing
- Clear migration path to Nautilus documented

**For Production:**
- Nautilus integration required
- TEE-based verifiable computation
- Trustless oracle with cryptographic proofs
- Higher operational complexity

The current implementation provides all core functionality while maintaining a clear path to production-grade security through Nautilus integration.
