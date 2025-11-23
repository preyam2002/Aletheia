# Local Testing Guide for Nautilus Oracle

This guide shows you how to test the Nautilus oracle locally without AWS Nitro Enclaves.

## Quick Start

### 1. Set Environment Variables

```bash
export OPENAI_API_KEY="your-openai-api-key"
export WALRUS_AGGREGATOR_URL="https://aggregator.walrus-testnet.walrus.space"
export SUI_RPC_URL="https://fullnode.testnet.sui.io:443"
export PACKAGE_ID="your-package-id"
export ORACLE_CAP_ID="your-oracle-cap-id"
```

### 2. Build Docker Image

```bash
cd nautilus-oracle
make build
```

### 3. Run Locally

```bash
make run
```

The oracle will start on `http://localhost:3000`

## Testing Endpoints

### Health Check (✅ Works Locally)

```bash
curl http://localhost:3000/health_check
```

**Expected Response:**
```json
{
  "status": "healthy",
  "checks": [
    ["openai", true],
    ["walrus", true],
    ["sui", true]
  ]
}
```

### Get Attestation (❌ Will Fail Locally)

```bash
curl http://localhost:3000/get_attestation
```

**Expected:** Error message because NSM (Nitro Security Module) is not available outside enclaves.

### Process Data / Resolution (⚠️ Partial - Attestation Will Fail)

```bash
curl -X POST http://localhost:3000/process_data \
  -H "Content-Type: application/json" \
  -d '{
    "market_id": "0x123...",
    "claim": "Test claim",
    "evidence_blob_id": "your-walrus-blob-id",
    "outcomes": ["YES", "NO"]
  }'
```

**What Works:**
- ✅ Evidence retrieval from Walrus
- ✅ OpenAI claim verification
- ✅ Resolution logic and decision-making
- ✅ Response formatting

**What Fails:**
- ❌ Attestation generation (requires Nitro Enclave)

## Alternative: Test Without Docker

You can also run the Rust code directly:

### 1. Install Rust

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

### 2. Set Environment Variables

Same as above.

### 3. Run Tests

```bash
cd nautilus-oracle
cargo test
```

### 4. Run the Server (Development)

```bash
cargo run
```

Note: Attestation generation will still fail, but you can test all other functionality.

## Testing Individual Components

### Test Walrus Client

```rust
// In nautilus-oracle/src/walrus.rs
// You can test this with cargo test
```

### Test OpenAI Client

```rust
// In nautilus-oracle/src/openai.rs
// You can test this with cargo test
```

### Test Resolution Logic

The resolution logic in `process_data` will work locally except for attestation generation.

## Limitations of Local Testing

1. **No Attestation Generation**: The `get_attestation` endpoint and attestation generation in `process_data` will fail because they require the Nitro Security Module (NSM) which is only available in AWS Nitro Enclaves.

2. **No Cryptographic Proof**: Without attestations, you can't verify the execution integrity that Nautilus provides.

3. **Testing Focus**: Local testing is best for:
   - Verifying API endpoints work
   - Testing Walrus integration
   - Testing OpenAI integration
   - Testing resolution logic
   - Debugging code changes

## Mock Attestation for Testing

If you want to test the full flow locally, you could modify the code to generate mock attestations when running outside an enclave. However, these won't be valid for on-chain verification.

## Next Steps

For full testing with attestations:
1. Deploy to AWS EC2 with Nitro Enclave support
2. Build the enclave image: `make build-enclave`
3. Run the enclave: `make run-enclave`
4. Test through the proxy service

See [docs/NAUTILUS_TESTING_GUIDE.md](../docs/NAUTILUS_TESTING_GUIDE.md) for complete testing instructions.

