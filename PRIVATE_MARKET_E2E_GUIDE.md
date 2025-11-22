# Private Market E2E Testing Guide

This guide covers end-to-end testing for the Nautilus TEE + SEAL private market implementation.

## Architecture Overview

```
┌─────────────┐    SEAL      ┌──────────────┐
│  Frontend   │─────────────>│   Sui Chain  │
│  (encrypt)  │   encrypted  │  (contract)  │
└─────────────┘     data      └──────┬───────┘
                                     │ event
                                     v
                            ┌────────────────┐
                            │ Nautilus TEE   │
                            │ (decrypt LMSR) │
                            └───────┬────────┘
                                    │ signed update
                                    v
                    ┌───────────────┴────────────────┐
                    │                                 │
             ┌──────v──────┐                  ┌──────v──────┐
             │   Backend   │                  │   Oracle    │
             │  (proxy)    │                  │ (monitor)   │
             └─────────────┘                  └─────────────┘
```

## Components

### 1. Smart Contract (`contracts/sources/private_market.move`)

**Functions:**
- `create_private_market()` - Create TEE-integrated market
- `submit_encrypted_trade()` - User submits SEAL-encrypted trade
- `update_market_state()` - TEE submits signed aggregate state
- `claim_winnings()` - User claims with TEE signature
- `resolve_market()` - Oracle resolves with TEE attestation
- `seal_approve()` - SEAL key server authorization check

**Events:**
- `EncryptedTradeSubmitted` - Emitted when trade submitted
- `MarketStateUpdated` - Emitted when TEE updates aggregate
- `PrivateMarketResolved` - Emitted on resolution

### 2. Nautilus Enclave (`nautilus-enclave/`)

**Endpoints:**
- `GET /health` - Health check
- `GET /public_key` - Get enclave Ed25519 public key
- `GET /attestation` - Get AWS Nitro attestation document
- `GET /position/:market_id/:user` - Get user position
- `GET /claim/:market_id/:user` - Get claim approval + signature
- `POST /resolve/:market_id` - Resolve market (oracle function)
- `POST /process_trade` - Process encrypted trade (testing)

**State (in-memory):**
- User positions (private)
- LMSR market state (authoritative)
- Ed25519 signing keypair (TEE-generated)

### 3. Backend (`backend/src/routes/sealedMarkets.ts`)

**New Endpoints:**
- `POST /api/sealed-markets/:id/estimate-cost` - Estimate LMSR cost
- `GET /api/sealed-markets/:id/position/:user` - Proxy to TEE
- `POST /api/sealed-markets/:id/update-state` - TEE state updates

### 4. Oracle (`oracle/src/privateMarketHandler.ts`)

**Functionality:**
- Monitors `EncryptedTradeSubmitted` events
- Forwards events to TEE for processing
- Handles `PrivateMarketResolved` events
- Coordinates market resolution with TEE

### 5. Frontend (`frontend/src/lib/privateMarket.ts`)

**Functions:**
- `encryptPrivateTrade()` - SEAL encryption
- `buildSubmitTradeTransaction()` - Build on-chain tx
- `getPositionFromTee()` - Query TEE for position
- `estimateTradeCost()` - Call backend for estimate
- `requestClaimApproval()` - Get TEE claim signature

## E2E Test Flow

### Setup

1. **Deploy Contract**
   ```bash
   cd contracts
   sui client publish --gas-budget 100000000
   # Note the PACKAGE_ID
   ```

2. **Start TEE Enclave**
   ```bash
   cd nautilus-enclave
   cp .env.example .env
   # Set PACKAGE_ID, SUI_RPC_URL
   cargo run
   ```

3. **Start Backend**
   ```bash
   cd backend
   # Set TEE_ENCLAVE_URL=http://localhost:3001
   # Set TEE_API_KEY=your_secret_key
   npm run dev
   ```

4. **Start Oracle**
   ```bash
   cd oracle
   # Set TEE_ENCLAVE_URL=http://localhost:3001
   npm run dev
   ```

### Running E2E Tests

```bash
cd e2e

# Configure environment
export PRIVATE_MARKET_PACKAGE_ID=0x...
export SUI_TEST_PRIVATE_KEY=0x...
export TEE_ENCLAVE_URL=http://localhost:3001
export BACKEND_URL=http://localhost:4001

# Run private market tests
npm run test:private
```

### Test Cases

**Test 1: TEE Health Check**
- ✅ Verify TEE enclave is running
- ✅ Confirm /health endpoint responds

**Test 2: Enclave Public Key**
- ✅ Retrieve TEE's Ed25519 public key
- ✅ Verify key format

**Test 3: Trade Cost Estimation**
- ✅ Call backend /estimate-cost endpoint
- ✅ Verify LMSR calculation
- ✅ Check probability updates

**Test 4: SEAL Encryption**
- ✅ Encrypt trade data with SEAL
- ✅ Verify encryption ID generation
- ✅ Confirm no plaintext leakage

**Test 5: Submit Encrypted Trade**
- ✅ Build on-chain transaction
- ✅ Submit only encrypted data
- ✅ Verify event emission

**Test 6: TEE Position Query**
- ✅ Query TEE for user position
- ✅ Verify position tracking
- ✅ Confirm privacy (only user sees own position)

**Test 7: Backend Position Proxy**
- ✅ Backend proxies position request to TEE
- ✅ Verify response format
- ✅ Test fallback behavior

**Test 8: Claim Approval**
- ✅ Request claim signature from TEE
- ✅ Verify Ed25519 signature
- ✅ Check nonce and timestamp

## Environment Variables

### E2E Tests

```bash
# Required
PRIVATE_MARKET_PACKAGE_ID=0x...        # Deployed contract package ID
SUI_TEST_PRIVATE_KEY=0x...              # Test wallet private key

# Services
TEE_ENCLAVE_URL=http://localhost:3001   # Nautilus enclave URL
BACKEND_URL=http://localhost:4001       # Backend API URL

# Optional
SUI_NETWORK=testnet                     # testnet, mainnet, devnet
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
```

### Backend

```bash
# Add to backend/.env
TEE_ENCLAVE_URL=http://localhost:3001
TEE_API_KEY=your_secret_api_key_here
```

### Oracle

```bash
# Add to oracle/.env
TEE_ENCLAVE_URL=http://localhost:3001
PRIVATE_MARKET_POLLING_INTERVAL_MS=5000
```

### Nautilus Enclave

```bash
# Add to nautilus-enclave/.env
PACKAGE_ID=0x...                        # Private market package ID
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
SEAL_PACKAGE_ID=0x...                   # SEAL package ID (for decryption)
```

## Privacy Verification

### On-Chain Data Inspection

```bash
# Query market object
sui client object <MARKET_ID>

# What you should see:
# ✅ market_id: public
# ✅ probabilities: public (aggregate)
# ✅ total_volume: public (aggregate)
# ✅ enclave_config_id: public
# ❌ individual positions: NOT on-chain
# ❌ trade details: NOT on-chain
# ❌ user addresses: NOT on-chain (only in events as encrypted blobs)
```

### Event Inspection

```bash
# Query EncryptedTradeSubmitted events
sui client events --query-type MoveEventType \
  --query-value "<PACKAGE_ID>::private_market::EncryptedTradeSubmitted"

# What you should see:
# ✅ market_id: public
# ✅ user: public (trader address)
# ✅ encrypted_data: public (but encrypted!)
# ✅ encryption_id: public (SEAL nonce)
# ❌ outcome: NOT visible
# ❌ amount: NOT visible
# ❌ derived keys: NOT visible (major fix from previous implementation)
```

## Security Checklist

- [ ] No derived SEAL keys in transaction calldata
- [ ] Individual trade details never appear on-chain
- [ ] Only aggregate state (probabilities, volume) is public
- [ ] Position data only accessible via TEE
- [ ] TEE signs all state updates and claims
- [ ] Ed25519 signatures verified on-chain
- [ ] SEAL decryption only possible inside TEE
- [ ] Enclave registered with PCR values
- [ ] SEAL key servers verify TEE attestation

## Common Issues

### TEE Not Reachable

```
⚠️ TEE is not reachable
```

**Solution:**
- Check `TEE_ENCLAVE_URL` is correct
- Verify nautilus-enclave is running: `curl http://localhost:3001/health`
- Check firewall/network settings

### Backend Position Query Fails

```
❌ Backend position query failed: 404
```

**Solution:**
- Ensure backend has `TEE_ENCLAVE_URL` configured
- Verify TEE is running and reachable from backend
- Check market exists with `privacyMode: 'private'` or `'tee_compute'`

### SEAL Encryption Fails

```
❌ Failed to encrypt trade: No SEAL key servers available
```

**Solution:**
- Verify `@mysten/seal` SDK is installed
- Check SEAL key servers are deployed on testnet
- Confirm network is set to 'testnet' (SEAL mainnet not yet available)

### Transaction Fails: Invalid Signature

```
❌ Transaction failed: Invalid TEE signature
```

**Solution:**
- Verify enclave is registered on-chain
- Check `enclave_config_id` matches registered config
- Confirm Ed25519 public key matches enclave's key

## Deployment Checklist

- [ ] Deploy `private_market.move` contract
- [ ] Build Nautilus enclave Docker image
- [ ] Deploy enclave to AWS Nitro
- [ ] Extract PCR values from enclave
- [ ] Register enclave on-chain with `register_enclave()`
- [ ] Configure SEAL key servers to recognize PCR values
- [ ] Set `seal_approve` permissions
- [ ] Deploy backend with TEE proxy endpoints
- [ ] Deploy oracle with PrivateMarketHandler
- [ ] Update frontend with package ID
- [ ] Test E2E flow on testnet
- [ ] Monitor for privacy leaks
- [ ] Audit smart contract
- [ ] Security review of TEE implementation

## Expected Behavior

### User Flow

1. User encrypts trade with SEAL (client-side)
2. User submits only encrypted blob to chain
3. Event emitted with encrypted data
4. TEE picks up event, decrypts with SEAL
5. TEE executes LMSR internally
6. TEE signs and submits aggregate state update
7. Chain updates public probabilities/volume
8. User queries TEE for position (via backend)
9. Market resolves (oracle + TEE coordination)
10. User requests claim approval from TEE
11. User submits claim with TEE signature
12. Chain verifies signature and distributes winnings

### Privacy Guarantees

**Private:**
- Individual trade outcomes (YES/NO)
- Individual trade amounts
- Individual user positions
- Trade history per user
- Total shares held by each user

**Public:**
- Market probabilities (aggregate)
- Total trading volume (aggregate)
- Market metadata (question, end time, etc.)
- Resolution outcome
- Encrypted blobs (unreadable without TEE)

## Next Steps

1. Complete SEAL SDK integration (replace mock encryption)
2. Deploy to AWS Nitro Enclave
3. Test with real SEAL key servers
4. Add ZK proofs for additional privacy
5. Implement batched state updates
6. Add privacy-preserving charts
7. Multi-outcome market support
8. Cross-market privacy pools

---

For questions or issues, check:
- Smart Contract: `contracts/sources/private_market.move`
- TEE Server: `nautilus-enclave/README.md`
- Frontend Docs: `frontend/src/lib/privateMarket.ts`
