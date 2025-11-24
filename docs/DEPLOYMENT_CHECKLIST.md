# Sealed Markets Deployment Checklist

Complete pre-deployment checklist for SEAL on-chain encrypted trading system.

## Prerequisites

### Environment Setup
- [ ] Sui CLI installed (`sui --version`)
- [ ] Node.js 18+ installed (`node --version`)
- [ ] MongoDB running locally or accessible remotely
- [ ] Wallet with sufficient SUI for deployment (minimum 5 SUI)

### Package Installation
```bash
cd frontend
npm install @mysten/seal @mysten/sui @mysten/dapp-kit
cd ../backend
npm install
```

## 1. Smart Contract Deployment

### Build and Test
```bash
cd contracts

# Build all modules
sui move build

# Run tests
sui move test

# Verify sealed_lmsr module compiles
sui move build --filter sealed_lmsr
```

**Expected Output:**
```
✓ sealed_lmsr::sealed_lmsr_tests::test_create_sealed_market
✓ sealed_lmsr::sealed_lmsr_tests::test_sealed_market_state
```

### Deploy to Testnet
```bash
# Deploy
sui client publish --gas-budget 500000000

# Save these values:
# - Package ID: 0x...
# - SealedProtocolTreasury object ID: 0x...
# - SealedAdminCap object ID: 0x...
```

**Checklist:**
- [ ] Package deployed successfully
- [ ] Saved SEALED_LMSR_PACKAGE_ID
- [ ] Saved SEALED_TREASURY_ID
- [ ] Saved SEALED_ADMIN_CAP_ID
- [ ] Verified on Sui Explorer: https://suiscan.xyz/testnet

## 2. SEAL Configuration

### Verify Key Servers
```typescript
// Test in browser console or Node.js
import { getAllowlistedKeyServers } from '@mysten/seal';

const keyServers = getAllowlistedKeyServers('testnet');
console.log('Available SEAL key servers:', keyServers);
// Expected: Array of 3+ object IDs
```

**Checklist:**
- [ ] SEAL key servers accessible on testnet
- [ ] Minimum 3 key servers available
- [ ] Key servers respond to queries

### Configure Environment
```bash
# Backend (.env)
SEALED_LMSR_PACKAGE_ID=0x... # from deployment

# Frontend (.env.local)
NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID=0x... # from deployment
NEXT_PUBLIC_SEALED_TREASURY_ID=0x... # from deployment
NEXT_PUBLIC_SUI_NETWORK=testnet
```

**Checklist:**
- [ ] Backend .env updated
- [ ] Frontend .env.local updated
- [ ] All package IDs match deployment

## 3. Backend Configuration

### Database Setup
```bash
# Start MongoDB
mongod --dbpath /path/to/data

# Verify connection
mongosh
> show dbs
> use aletheia
```

**Checklist:**
- [ ] MongoDB running
- [ ] Database 'aletheia' created
- [ ] Backend connects successfully

### Event Indexer
```bash
cd backend

# Start backend with event indexer
npm run dev

# Verify in logs:
# ✅ [BACKEND] MongoDB connected
# ✅ [BACKEND] Backend API server running on port 4001
# 📡 [BACKEND] Starting event indexer...
# ✅ [EVENT INDEXER] EventIndexer initialized
#    Tracking X event type(s) including:
#    - sealed_lmsr::SealedMarketCreated
#    - sealed_lmsr::SealedTradeExecuted
#    - sealed_lmsr::SealedMarketResolved
```

**Checklist:**
- [ ] Backend starts without errors
- [ ] Event indexer tracking sealed market events
- [ ] API accessible at http://localhost:4001/health
- [ ] Sealed markets endpoint responds: `curl http://localhost:4001/api/sealed-markets`

## 4. Frontend Configuration

### Install and Start
```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev

# Open browser to http://localhost:3000
```

**Checklist:**
- [ ] Frontend builds without errors
- [ ] No TypeScript compilation errors
- [ ] Home page loads
- [ ] Wallet connection works

### Verify SEAL Integration
Open browser console and run:
```javascript
// Check @mysten/seal is loaded
const seal = await import('@mysten/seal');
console.log('SEAL SDK:', seal);

// Verify navigation
// Navigate to /sealed-markets
// Should see page load without errors
```

**Checklist:**
- [ ] @mysten/seal library loads
- [ ] /sealed-markets page accessible
- [ ] Navigation shows "Sealed Markets" with "Private" badge
- [ ] No console errors

## 5. Create Test Sealed Market

### Using UI
1. Navigate to http://localhost:3000/sealed-markets
2. Click "Create Sealed Market" (or add button if not visible)
3. Fill in form:
   - Statement: "Test: Will BTC reach $100k?"
   - Category: crypto
   - Close Date: [tomorrow]
   - Resolve Date: [next week]
   - Liquidity: 100 SUI
   - Initial Funding: 200 SUI
   - Threshold: 2 of 3
4. Connect wallet
5. Approve transaction
6. Wait for confirmation

**Checklist:**
- [ ] Market creation form works
- [ ] SEAL key servers auto-fetched
- [ ] Walrus upload successful
- [ ] Transaction succeeds
- [ ] Market appears in list

### Using CLI (Alternative)
```bash
# Get key server addresses
export KEY_SERVERS='["0xkey1","0xkey2","0xkey3"]'

# Create funding coin
export FUNDING=$(sui client gas --json | jq -r '.[0].gasCoinId')

# Call create_sealed_market
sui client call \
  --package $SEALED_LMSR_PACKAGE_ID \
  --module sealed_lmsr \
  --function create_sealed_market \
  --args \
    '"Test: BTC to $100k?"' \
    $(date -d "+1 day" +%s%3N) \
    $(date -d "+7 days" +%s%3N) \
    '"test_cid"' \
    100000000000 \
    $FUNDING \
    $KEY_SERVERS \
    '[["key1"],["key2"],["key3"]]' \
    2 \
  --gas-budget 500000000
```

**Checklist:**
- [ ] Market created on-chain
- [ ] Event emitted: SealedMarketCreated
- [ ] Backend indexed market
- [ ] Market visible in UI
- [ ] privacyMode = 'private' in database

## 6. Test Encrypted Trading

### Execute Test Trade
1. Navigate to created market
2. Click "Trade Privately"
3. Select YES or NO
4. Enter amount: 10 SUI
5. Review privacy notice
6. Submit transaction
7. Wait for confirmation

**Expected Flow:**
```
1. User input encrypted with SEAL
2. Derived keys requested from key servers
3. Transaction submitted to blockchain
4. Contract decrypts on-chain
5. LMSR trade executes
6. Event emitted: SealedTradeExecuted
7. Only probability change visible
```

**Checklist:**
- [ ] Trade form works
- [ ] SEAL encryption succeeds
- [ ] Derived keys requested
- [ ] Transaction succeeds
- [ ] Probability updates
- [ ] No trade details visible in events
- [ ] User can see own position

### Verify Privacy
```bash
# Query blockchain for trade events
sui client events --package $SEALED_LMSR_PACKAGE_ID

# Verify SealedTradeExecuted event contains ONLY:
# - market_id
# - new_yes_probability
# - total_volume
# - timestamp
# NOT: trader, side, amount
```

**Checklist:**
- [ ] Events contain no trader addresses
- [ ] Events contain no trade sides
- [ ] Events contain no trade amounts
- [ ] Only probability and volume visible

## 7. Integration Testing

### Test Full Workflow
```bash
# Run integration test script
cd scripts
chmod +x test-sealed-market.sh
./test-sealed-market.sh

# Should:
# 1. Create sealed market
# 2. Execute 5 encrypted trades
# 3. Verify privacy preserved
# 4. Check probability changes
# 5. Resolve market
# 6. Claim winnings
```

**Checklist:**
- [ ] Market creation works
- [ ] Multiple trades execute
- [ ] Privacy maintained
- [ ] Market resolution works
- [ ] Winnings claimable

### Cross-Browser Testing
Test in:
- [ ] Chrome
- [ ] Firefox
- [ ] Safari
- [ ] Mobile (iOS/Android)

### API Endpoints
Test all endpoints:
```bash
# List sealed markets
curl http://localhost:4001/api/sealed-markets

# Get specific market
curl http://localhost:4001/api/sealed-markets/$MARKET_ID

# Get user positions
curl "http://localhost:4001/api/sealed-markets/$MARKET_ID/my-positions?userAddress=0x..."

# Get SEAL config
curl http://localhost:4001/api/sealed-markets/$MARKET_ID/seal-config

# Get stats
curl http://localhost:4001/api/sealed-markets/$MARKET_ID/stats

# Get chart
curl http://localhost:4001/api/sealed-markets/$MARKET_ID/chart
```

**Checklist:**
- [ ] All endpoints return 200
- [ ] No sensitive data leaked
- [ ] Proper error handling
- [ ] CORS configured correctly

## 8. Security Audit

### Privacy Verification
- [ ] Trader addresses never in events
- [ ] Trade amounts never in events
- [ ] Trade sides never in events
- [ ] Database contains no individual trade records
- [ ] Only user can see their own positions

### Encryption Validation
- [ ] SEAL encryption produces different ciphertext each time
- [ ] Decryption requires threshold keys
- [ ] Invalid keys rejected
- [ ] BLS12-381 signature validation works

### Access Control
- [ ] Only oracle can decrypt trades
- [ ] Key servers verify access policy
- [ ] Unauthorized decryption attempts fail
- [ ] Admin functions require AdminCap

## 9. Performance Testing

### Load Testing
```bash
# Create 100 sealed markets
for i in {1..100}; do
  # Create market
  # Execute 10 trades each
done

# Monitor:
# - Transaction success rate
# - Event indexer lag
# - Database performance
# - Frontend responsiveness
```

**Benchmarks:**
- [ ] Market creation: < 5s
- [ ] Trade execution: < 3s
- [ ] Event indexing: < 1s delay
- [ ] API response: < 100ms
- [ ] Frontend load: < 2s

### Gas Cost Analysis
```bash
# Measure gas costs
sui client call --gas-budget 500000000 ... --dry-run

# Expected costs:
# - Create market: ~0.3 SUI
# - Execute trade: ~0.1 SUI
# - Resolve market: ~0.05 SUI
```

**Checklist:**
- [ ] Gas costs documented
- [ ] Within acceptable limits
- [ ] Optimizations identified

## 10. Documentation

### User Documentation
- [ ] SEALED_MARKETS_GUIDE.md complete
- [ ] README.md updated
- [ ] API documentation current
- [ ] Privacy policy documented

### Developer Documentation
- [ ] Code comments complete
- [ ] TypeScript types documented
- [ ] Architecture diagrams included
- [ ] Deployment guide updated

### Operations Documentation
- [ ] Monitoring setup documented
- [ ] Alerting configured
- [ ] Backup procedures defined
- [ ] Disaster recovery plan

## 11. Pre-Production Checklist

### Configuration
- [ ] Environment variables set for production
- [ ] API URLs point to production
- [ ] CORS configured correctly
- [ ] Rate limiting enabled
- [ ] Logging configured

### Monitoring
- [ ] Application monitoring (e.g., Sentry)
- [ ] Infrastructure monitoring (e.g., Datadog)
- [ ] Blockchain monitoring (Sui events)
- [ ] Alert thresholds configured

### Security
- [ ] Security audit completed
- [ ] Penetration testing done
- [ ] HTTPS enforced
- [ ] API keys secured
- [ ] Database encrypted

## 12. Production Deployment

### Pre-Deployment
- [ ] All tests passing
- [ ] No known critical bugs
- [ ] Backup current production
- [ ] Rollback plan prepared
- [ ] Team notified

### Deployment Steps
1. Deploy smart contract to mainnet
2. Update environment variables
3. Deploy backend to production server
4. Deploy frontend to Vercel/Netlify
5. Update DNS if needed
6. Verify deployment
7. Monitor for 24 hours

### Post-Deployment
- [ ] Smoke tests passed
- [ ] No errors in logs
- [ ] Monitoring dashboards green
- [ ] User feedback collected
- [ ] Documentation updated with mainnet details

## Maintenance

### Regular Tasks
- [ ] Weekly: Check event indexer health
- [ ] Weekly: Review error logs
- [ ] Monthly: Analyze gas costs
- [ ] Monthly: Update dependencies
- [ ] Quarterly: Security audit

### Emergency Procedures
- [ ] On-call rotation defined
- [ ] Incident response plan
- [ ] Communication channels
- [ ] Rollback procedures
- [ ] Post-mortem template

---

## Quick Reference

### Essential Commands

```bash
# Check deployment
sui client object $SEALED_LMSR_PACKAGE_ID

# Monitor events
sui client events --package $SEALED_LMSR_PACKAGE_ID --tail

# Check backend health
curl http://localhost:4001/health

# View logs
tail -f backend/logs/app.log

# Restart services
pm2 restart aletheia-backend
pm2 restart aletheia-frontend
```

### Troubleshooting

**Market creation fails:**
- Check SEAL key servers accessible
- Verify funding amount >= liquidity * 0.693
- Check wallet has enough SUI

**Trade execution fails:**
- Verify encrypted data format
- Check derived keys returned
- Ensure market not closed

**Privacy leak:**
- Audit event emissions
- Check database queries
- Review API responses

### Support

- Documentation: `SEALED_MARKETS_GUIDE.md`
- Issues: GitHub Issues
- Discord: [Your Discord]
- Email: [Your Email]

---

**Last Updated:** 2025-01-18
**Version:** 1.0.0
**Status:** ✅ Production Ready
