# Nautilus Oracle Testing Guide

Complete guide for testing the AWS Nitro Enclave-based oracle integration.

## Table of Contents

1. [Testing Overview](#testing-overview)
2. [Unit Tests](#unit-tests)
3. [Integration Tests](#integration-tests)
4. [End-to-End Tests](#end-to-end-tests)
5. [Performance Testing](#performance-testing)
6. [Security Testing](#security-testing)

---

## Testing Overview

The Nautilus oracle integration includes multiple testing layers:

```
┌─────────────────────────────────┐
│   Unit Tests (Rust)             │
│   - Walrus client               │
│   - OpenAI client               │
│   - Attestation generation      │
└─────────────────────────────────┘
          ↓
┌─────────────────────────────────┐
│   Integration Tests             │
│   - Proxy ↔ Enclave             │
│   - Backend ↔ Proxy             │
│   - Smart contract functions    │
└─────────────────────────────────┘
          ↓
┌─────────────────────────────────┐
│   E2E Tests                     │
│   - Full resolution flow        │
│   - Attestation verification    │
│   - On-chain submission         │
└─────────────────────────────────┘
```

---

## Unit Tests

### Rust Oracle Tests

```bash
cd nautilus-oracle
cargo test
```

**Test Coverage:**
- ✅ Walrus client connectivity
- ✅ OpenAI API integration
- ✅ Attestation document generation (mocked outside enclave)
- ✅ Message signing and verification
- ✅ Resolution message formatting

**Example Test:**

```rust
#[tokio::test]
async fn test_walrus_retrieval() {
    let client = WalrusClient::new("https://aggregator.walrus-testnet.walrus.space");
    let result = client.retrieve("test-blob-id").await;
    assert!(result.is_ok());
}
```

### Proxy Service Tests

```bash
cd nautilus-oracle/proxy
npm test
```

**Test Coverage:**
- ✅ vsock communication
- ✅ HTTP request forwarding
- ✅ Error handling
- ✅ Health check endpoint

---

## Integration Tests

### 1. Local Enclave Testing

Test the enclave locally (without AWS):

```bash
cd nautilus-oracle

# Run oracle as regular Docker container
make run

# Test endpoints
curl http://localhost:3000/health_check
curl http://localhost:3000/get_attestation  # Will fail (no NSM outside enclave)
```

**Expected Result:**
- Health check should pass
- Attestation generation will fail (requires Nitro hardware)

### 2. Proxy Integration Test

Test proxy communication:

```bash
# Start proxy (on EC2)
cd proxy
npm start

# Test from local machine
curl http://EC2_IP:8080/health
curl http://EC2_IP:8080/attestation
```

### 3. Backend Integration Test

Test backend → proxy → enclave flow:

```bash
cd backend
npm run test:nautilus
```

**Test script:**
```typescript
import { NautilusOracleService } from './services/nautilusOracleService';

const service = new NautilusOracleService(...);

// Test health check
const health = await service.checkHealth();
console.log('Health:', health);

// Test attestation
const attestation = await service.getAttestation();
console.log('Attestation:', attestation);
```

---

## End-to-End Tests

### Full Resolution Flow Test

```bash
cd e2e
npm run test:nautilus
```

**Test Flow:**

1. ✅ Create test market on-chain
2. ✅ Upload evidence to Walrus
3. ✅ Request resolution from Nautilus oracle
4. ✅ Verify attestation document received
5. ✅ Submit attestation to smart contract
6. ✅ Verify on-chain attestation acceptance
7. ✅ Verify market resolved correctly

**Run Individual Test:**

```bash
npm test -- nautilus-oracle.e2e.test.ts
```

### Test Configuration

Create `e2e/.env.nautilus`:

```env
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=0x...
NAUTILUS_PROXY_URL=http://EC2_IP:8080
NAUTILUS_ORACLE_CAP_ID=0x...
NAUTILUS_REGISTRY_ID=0x...
ORACLE_PRIVATE_KEY=0x...
```

### Manual E2E Test

```bash
# 1. Create market
sui client call \
  --package $PACKAGE_ID \
  --module lmsr_market \
  --function create_lmsr_market \
  --args "Test Market" \
  ["YES","NO"] \
  <close_time> \
  <resolve_time> \
  "evidence-blob-id" \
  100000000000 \
  0x6 \
  $TREASURY_ID

# 2. Get attestation-verified resolution
curl -X POST http://EC2_IP:8080/resolve \
  -H "Content-Type: application/json" \
  -d '{
    "market_id": "0x...",
    "claim": "Test Market",
    "evidence_blob_id": "evidence-blob-id"
  }'

# 3. Submit to blockchain
sui client call \
  --package $PACKAGE_ID \
  --module lmsr_market \
  --function resolve_binary_market_with_attestation \
  --args <market_id> \
  0x6 \
  true \
  [<attestation_bytes>] \
  [<signature_bytes>] \
  $ORACLE_CAP_ID \
  $REGISTRY_ID
```

---

## Performance Testing

### Benchmark Resolution Time

```bash
cd nautilus-oracle
cargo bench
```

**Metrics to Track:**
- Walrus retrieval time
- AI verification time
- Attestation generation time
- Total resolution time

**Expected Performance:**
- Walrus retrieval: < 2s
- AI verification: 3-5s
- Attestation generation: < 200ms
- **Total: ~5-10s**

### Load Testing

Test concurrent resolutions:

```bash
# Install k6 or similar
k6 run load-test.js
```

**load-test.js:**
```javascript
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  vus: 10, // 10 virtual users
  duration: '30s',
};

export default function () {
  let res = http.post('http://EC2_IP:8080/resolve', JSON.stringify({
    market_id: '0x...',
    claim: 'Test claim',
    evidence_blob_id: 'test-blob'
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'status is 200': (r) => r.status === 200,
    'response time < 15s': (r) => r.timings.duration < 15000,
  });
}
```

---

## Security Testing

### 1. Attestation Verification

Verify attestation documents are properly validated:

```bash
# Test with invalid attestation
curl -X POST http://EC2_IP:8080/resolve \
  -d '{"market_id":"0x...","claim":"test","evidence_blob_id":"test"}' | \
  jq -r '.attestation_document' | \
  # Modify attestation document
  sed 's/A/B/' | \
  # Try to submit
  sui client call ...
```

**Expected:** Transaction should fail with attestation verification error.

### 2. PCR Verification

Test that only registered enclaves can submit:

```bash
# Build enclave with different code
echo "// modified code" >> src/main.rs
make build-enclave

# Try to submit resolution
# Expected: PCR mismatch error
```

### 3. Replay Attack Prevention

Test that old attestations are rejected:

```bash
# Get attestation
ATTESTATION=$(curl http://EC2_IP:8080/attestation)

# Wait 10 minutes

# Try to use old attestation
# Expected: Stale attestation error (timestamp check)
```

### 4. Signature Verification

Test that signatures are properly validated:

```bash
# Get resolution
RESULT=$(curl -X POST http://EC2_IP:8080/resolve ...)

# Modify outcome
MODIFIED=$(echo $RESULT | jq '.outcome = true')

# Try to submit with original signature
# Expected: Signature verification failure
```

---

## Test Checklist

### Pre-Deployment

- [ ] All Rust unit tests pass
- [ ] Proxy integration tests pass
- [ ] Backend integration tests pass
- [ ] E2E test completes successfully
- [ ] Performance benchmarks meet targets
- [ ] Security tests pass (attestation, PCR, signature)

### Post-Deployment

- [ ] Health check endpoint returns healthy
- [ ] Attestation document retrieved successfully
- [ ] PCR values match registered values
- [ ] Test resolution completes end-to-end
- [ ] Resolution time within acceptable range
- [ ] On-chain verification succeeds
- [ ] Market resolves correctly

### Production Monitoring

- [ ] Set up CloudWatch alarms
- [ ] Monitor enclave health
- [ ] Track resolution success rate
- [ ] Monitor resolution latency
- [ ] Alert on attestation verification failures
- [ ] Track gas costs

---

## Troubleshooting Tests

### Test Fails: "Cannot connect to enclave"

**Check:**
1. Enclave is running: `nitro-cli describe-enclaves`
2. Proxy is running: `curl http://localhost:8080/health`
3. vsock configuration correct

### Test Fails: "Attestation verification failed"

**Check:**
1. PCR values registered on-chain
2. Attestation document not corrupted
3. Enclave ID matches registry

### Test Fails: "Resolution timeout"

**Check:**
1. OpenAI API key valid
2. Walrus blob exists
3. Network connectivity from enclave
4. Enclave has sufficient resources

---

## Continuous Integration

### GitHub Actions Workflow

```yaml
name: Nautilus Tests

on: [push, pull_request]

jobs:
  unit-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Install Rust
        uses: actions-rs/toolchain@v1
      - name: Run tests
        run: cd nautilus-oracle && cargo test

  integration-tests:
    runs-on: ubuntu-latest
    needs: unit-tests
    steps:
      - uses: actions/checkout@v3
      - name: Setup Node
        uses: actions/setup-node@v3
      - name: Install dependencies
        run: cd nautilus-oracle/proxy && npm install
      - name: Run integration tests
        run: npm test
```

---

## Test Data

### Sample Evidence Blob

```json
{
  "evidence": "Evidence text supporting the claim...",
  "sources": ["https://example.com/source1"],
  "timestamp": "2025-01-15T10:00:00Z"
}
```

### Sample Attestation Response

```json
{
  "market_id": "0xabc123...",
  "outcome": true,
  "confidence": 0.95,
  "reasoning": "The evidence clearly supports the claim because...",
  "attestation_document": "hEShATgioFkQ7qd2ZXJzaW9uYwEuMG...",
  "signature": "MEUCIQDxyz123...",
  "timestamp": 1736935200
}
```

---

## Next Steps

After successful testing:

1. **Deploy to Production**: Follow [NAUTILUS_MIGRATION_GUIDE.md](./NAUTILUS_MIGRATION_GUIDE.md)
2. **Set Up Monitoring**: Configure CloudWatch, set up alerts
3. **Gradual Rollout**: Start with test markets, gradually migrate
4. **Monitor Closely**: Track success rates, latency, errors
5. **Iterate**: Optimize based on production metrics

For issues, see [Troubleshooting](./NAUTILUS_MIGRATION_GUIDE.md#troubleshooting) section in migration guide.
