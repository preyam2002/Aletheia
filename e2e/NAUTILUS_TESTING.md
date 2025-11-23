# Nautilus Oracle E2E Testing Guide

This guide covers the comprehensive end-to-end tests for the Nautilus Oracle integration, including the proxy service and enclave communication.

## Overview

The Nautilus integration includes two main test suites:

1. **`nautilus-oracle-comprehensive.e2e.test.ts`** - Comprehensive tests for the full Nautilus oracle flow
2. **`nautilus-proxy-service.e2e.test.ts`** - Tests specifically for the proxy service layer

## Test Coverage

### Comprehensive Oracle Tests

The comprehensive test suite covers:

#### Health & Connectivity
- ✅ Proxy service health checks
- ✅ Enclave status and measurements
- ✅ Attestation document retrieval
- ✅ Error handling for connectivity issues

#### Market Creation
- ✅ Binary market creation for Nautilus resolution
- ✅ Multi-outcome market creation
- ✅ Early resolution market creation

#### Binary Market Resolution
- ✅ Resolution with attestation verification
- ✅ Invalid attestation rejection
- ✅ On-chain verification

#### Multi-Outcome Market Resolution
- ✅ Multi-outcome resolution with attestation
- ✅ Winning outcome index validation
- ✅ On-chain state verification

#### Early Resolution
- ✅ Early resolution with attestation
- ✅ Bypassing resolve_time checks
- ✅ Evidence summary handling

#### Enclave Registry Operations
- ✅ Enclave key registration
- ✅ Registry state queries
- ✅ PCR value validation (48 bytes)
- ✅ Invalid PCR length rejection (EInvalidPCR)
- ✅ Enclave registration status verification

#### End-to-End Flow
- ✅ Complete flow: create → resolve → verify
- ✅ Concurrent resolution requests
- ✅ Transaction confirmation

#### Error Handling
- ✅ Missing market ID handling
- ✅ Missing evidence handling
- ✅ Proxy timeout handling
- ✅ Invalid attestation rejection
- ✅ Unregistered enclave rejection (ENotRegistered)
- ✅ Early resolution rejection (ENotYetResolvable)
- ✅ Invalid PCR length rejection (EInvalidPCR)
- ✅ AttestationVerified event emission

### Proxy Service Tests

The proxy service test suite covers:

#### Health Endpoints
- ✅ Proxy health status
- ✅ Enclave health checks
- ✅ Unavailable enclave handling

#### Attestation Endpoint
- ✅ Attestation document retrieval via proxy
- ✅ Timeout handling
- ✅ Base64 encoding validation

#### Resolution Endpoint
- ✅ Request forwarding to enclave
- ✅ Required field validation
- ✅ Multi-outcome request handling
- ✅ Response validation

#### Enclave Status Endpoints
- ✅ Enclave status retrieval
- ✅ Enclave log retrieval
- ✅ Status query error handling

#### Error Handling
- ✅ Unknown endpoint handling (404)
- ✅ Malformed JSON rejection
- ✅ Network error handling

#### Performance
- ✅ Concurrent request handling
- ✅ Response time validation

## Prerequisites

### Environment Variables

Required environment variables:

```bash
# Sui Configuration
SUI_NETWORK=testnet
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=<your-package-id>
PROTOCOL_TREASURY_ID=<treasury-id>
SUI_TEST_PRIVATE_KEY=<private-key-hex>

# Nautilus Configuration
NAUTILUS_PROXY_URL=http://localhost:8080
NAUTILUS_ORACLE_CAP_ID=<oracle-capability-id>
NAUTILUS_REGISTRY_ID=<enclave-registry-id>
ADMIN_CAP_ID=<admin-capability-id>  # Optional, for registry operations
```

### Services Required

1. **Nautilus Proxy Service** - Must be running on `NAUTILUS_PROXY_URL`
2. **Nautilus Enclave** - Must be running and accessible via proxy
3. **Sui Testnet** - Network access required
4. **Test Wallet** - Must have sufficient SUI for transactions

## Running Tests

### Run All Nautilus Tests

```bash
cd e2e
npm run test:nautilus-all
```

### Run Comprehensive Oracle Tests Only

```bash
npm run test:nautilus
```

### Run Proxy Service Tests Only

```bash
npm run test:nautilus-proxy
```

### Run Individual Test Files

```bash
# Comprehensive tests
tsx src/nautilus-oracle-comprehensive.e2e.test.ts

# Proxy service tests
tsx src/nautilus-proxy-service.e2e.test.ts
```

### Run All E2E Tests (Including Nautilus)

```bash
npm test
```

## Test Behavior

### Graceful Degradation

The tests are designed to gracefully handle cases where Nautilus is not available:

- Tests check for Nautilus availability before running
- Tests skip with informative messages if services are unavailable
- Tests continue with other available services

### Retry Logic

Tests include retry logic with exponential backoff for:
- Network timeouts
- Temporary service unavailability
- Transaction confirmation delays

### Error Handling

Tests validate:
- Proper error responses
- Error message clarity
- Graceful failure modes

## Expected Test Flow

### Comprehensive Oracle Test Flow

1. **Setup** - Initialize services and check availability
2. **Health Checks** - Verify proxy and enclave health
3. **Market Creation** - Create test markets (binary, multi-outcome, early resolution)
4. **Resolution** - Get resolutions from enclave with attestations
5. **On-Chain Submission** - Submit attestation-verified resolutions
6. **Verification** - Verify market state on-chain
7. **Registry Operations** - Test enclave registry management
8. **Error Scenarios** - Test error handling

### Proxy Service Test Flow

1. **Health Endpoints** - Test health check functionality
2. **Attestation** - Test attestation retrieval
3. **Resolution** - Test resolution request forwarding
4. **Status** - Test enclave status queries
5. **Error Handling** - Test error scenarios
6. **Performance** - Test concurrent requests

## Troubleshooting

### "Nautilus not available" Messages

If you see these messages, it means:
- The proxy service is not running
- The proxy service is not accessible at `NAUTILUS_PROXY_URL`
- Network connectivity issues

**Solution**: Start the Nautilus proxy service:
```bash
cd nautilus-oracle/proxy
npm start
```

### "Enclave not available" Messages

If you see these messages, it means:
- The enclave is not running
- The enclave is not accessible via proxy
- vsock communication issues

**Solution**: Ensure the enclave is running and accessible:
```bash
# Check enclave status
nitro-cli describe-enclaves
```

### Transaction Failures

If transactions fail:
- Check SUI balance: `sui client gas`
- Verify object IDs are correct
- Check network connectivity
- Verify package ID is correct

### Attestation Failures

If attestation retrieval fails:
- Check enclave is running
- Verify enclave can generate attestations
- Check enclave logs for errors

## Test Output

### Successful Test Run

```
🧪 Nautilus Oracle Comprehensive E2E Tests
==========================================

Network: testnet
Package ID: 0x...
Nautilus Proxy: http://localhost:8080
Test Address: 0x...

✅ Nautilus oracle service initialized

🏥 Checking proxy service health...
✅ Proxy: healthy
✅ Enclave: healthy
   Checks: [["openai", true], ["walrus", true], ["sui", true]]

📜 Retrieving attestation document...
✅ Attestation document retrieved
   Public key: abc123...
   Document size: 1234 bytes
   ...

✅ All tests passed!
```

### Skipped Tests

Tests will skip gracefully if services are unavailable:

```
⏭️  Skipping - Nautilus not available
```

## Integration with CI/CD

These tests can be integrated into CI/CD pipelines:

```yaml
# Example GitHub Actions
- name: Run Nautilus E2E Tests
  run: |
    cd e2e
    npm install
    npm run test:nautilus-all
  env:
    SUI_NETWORK: testnet
    NAUTILUS_PROXY_URL: ${{ secrets.NAUTILUS_PROXY_URL }}
    # ... other env vars
```

## Best Practices

1. **Run tests in isolated environments** - Use testnet, not mainnet
2. **Monitor test costs** - Each test performs real transactions
3. **Check service health first** - Verify services are running
4. **Review test output** - Check for warnings and skipped tests
5. **Keep test data separate** - Use unique market statements with timestamps

## Additional Resources

- [Nautilus Integration Guide](../../docs/NAUTILUS_INTEGRATION.md)
- [Nautilus Production Deployment](../../docs/NAUTILUS_PRODUCTION_DEPLOYMENT.md)
- [Proxy Service README](../../nautilus-oracle/proxy/README.md)
- [E2E Test README](./README.md)

