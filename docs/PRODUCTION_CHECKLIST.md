# 🚀 PRODUCTION DEPLOYMENT CHECKLIST

## Quick Start

**Time Required**: 4-6 hours (first deployment)
**Team**: 2-3 people recommended
**Best Time**: Off-peak hours, weekday afternoon

---

## ✅ PHASE 1: SMART CONTRACT DEPLOYMENT (1-2 hours)

### 1.1 Build & Test
```bash
cd contracts
sui move build
sui move test
```

Expected: All 7 test suites pass ✅

### 1.2 Deploy to Testnet
```bash
sui client publish --gas-budget 100000000
```

Save these Object IDs:
- PACKAGE_ID
- ADMIN_REGISTRY_ID
- GAME_TREASURY_ID
- GAME_STATS_ID
- GAME_ADMIN_CAP_ID

### 1.3 Fund Treasuries
```bash
# Price Game Treasury: 100+ SUI recommended
# Test all features on testnet first
```

### 1.4 Test on Testnet
- [ ] Create market
- [ ] Place trade
- [ ] Start price game
- [ ] Resolve & claim

### 1.5 Deploy to Mainnet
```bash
# Only when testnet verified ✅
sui client publish --gas-budget 100000000
```

---

## ✅ PHASE 2: ENVIRONMENT SETUP (30 mins)

### 2.1 Backend .env
```bash
SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
PACKAGE_ID=<mainnet_package_id>
MONGODB_URI=<mongodb_connection>
PORT=4001
```

### 2.2 Frontend .env.local
```bash
NEXT_PUBLIC_PACKAGE_ID=<mainnet_package_id>
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_GAME_TREASURY_ID=<treasury_id>
NODE_ENV=production
```

### 2.3 Verify Variables
- [ ] All 14 required variables set
- [ ] No placeholder values
- [ ] Production URLs configured

---

## ✅ PHASE 3: CODE OPTIMIZATION (1-2 hours)

### 3.1 Remove Console Logs (157 found)
```typescript
// Replace with conditional logging
if (process.env.NODE_ENV === 'development') {
  console.log(...);
}
```

### 3.2 Pin Dependencies
```json
"@mysten/sui": "^1.24.0" // Not "latest"
```

### 3.3 Fix TypeScript
- [ ] Remove @ts-nocheck from MarketCard.tsx
- [ ] Fix 3 implicit 'any' types

---

## ✅ PHASE 4: DEPLOYMENT (1 hour)

### 4.1 Build
```bash
# Frontend
cd frontend && npm run build

# Backend
cd backend && npm run build
```

### 4.2 Deploy (Choose one)

**Option A: PM2**
```bash
pm2 start backend/dist/index.js --name backend
pm2 start frontend -- start --name frontend
```

**Option B: Docker**
```bash
docker-compose up -d
```

**Option C: Vercel + Railway**
```bash
vercel --prod  # Frontend
railway up     # Backend
```

---

## ✅ PHASE 5: VERIFICATION (30 mins)

- [ ] API health check responds
- [ ] Frontend loads
- [ ] Wallet connects
- [ ] Market creation works
- [ ] Trading works
- [ ] Price game works
- [ ] Admin features work

---

## 🔒 SECURITY CHECKLIST

- [ ] HTTPS enabled
- [ ] CORS configured
- [ ] Rate limiting active
- [ ] Secrets in environment only
- [ ] MongoDB authenticated
- [ ] Backups configured

---

## 📊 MONITORING

Day 1-7: Monitor hourly
- API uptime
- Error rates
- Gas costs
- User activity

Week 2+: Monitor daily

---

## 🆘 EMERGENCY CONTACTS

- DevOps Lead: _______
- Smart Contract Dev: _______
- On-call Engineer: _______

---

**Status**: ✅ Ready for Production
