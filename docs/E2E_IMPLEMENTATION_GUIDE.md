# Aletheia LMSR Prediction Market - Complete E2E Implementation Guide

## 🎯 Overview

This guide provides complete end-to-end setup and deployment instructions for the Aletheia prediction market system using **LMSR (Logarithmic Market Scoring Rule)** for bounded losses and automatic price balancing.

## 📊 Architecture

### Smart Contracts (Move)
- **lmsr_simple.move** - Main LMSR prediction market contract
- **math.move** - Fixed-point mathematics library for LMSR calculations

### Backend Services
1. **Oracle Service** (TypeScript) - AI-powered market resolution
2. **MongoDB Backend API** (Express) - Market history and probability tracking
3. **Frontend** (Next.js + React) - User interface

### Key Features
- ✅ LMSR algorithm for bounded loss (max loss = 693 SUI per 1000 SUI liquidity)
- ✅ Automatic price balancing (P(YES) + P(NO) = 1.0 always)
- ✅ AI Oracle resolution using OpenAI
- ✅ Real-time probability tracking
- ✅ MongoDB for historical data and graphs
- ✅ Walrus integration for evidence storage

---

## 🚀 Quick Start

### Prerequisites

```bash
# Install required tools
- Node.js 18+
- Sui CLI
- MongoDB 6.0+
```

### 1. Deploy Smart Contracts

```bash
cd contracts

# Build contracts
sui move build

# Deploy to testnet
sui client publish --gas-budget 100000000

# Save the Package ID and Oracle Capability object ID
# You'll need these for .env files
```

**Expected Output:**
```
Published Objects:
- Package ID: 0xda63488f... <-- Save this
- OracleCapability: 0x1234abcd... <-- Save this
```

### 2. Setup MongoDB

**Option A: Local MongoDB**
```bash
# Install MongoDB
brew install mongodb-community@6.0  # macOS
# or apt-get install mongodb         # Linux

# Start MongoDB
mongod --dbpath /data/db
```

**Option B: MongoDB Atlas (Cloud)**
- Create free cluster at https://cloud.mongodb.com
- Get connection string

### 3. Setup Backend API

```bash
cd backend

# Install dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env with your values
MONGODB_URI=mongodb://localhost:27017/aletheia
PORT=3001
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=<your-package-id-from-step-1>

# Build and start
npm run build
npm start
```

**Expected Output:**
```
✅ MongoDB connected
🚀 Backend API server running on port 3001
📡 Starting event indexer...
✅ Event indexer started
```

### 4. Setup Oracle Service

```bash
cd oracle

# Create .env if not exists
cp .env.example .env

# Edit .env with your values
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=<your-package-id>
ORACLE_CAP_ID=<oracle-capability-id-from-step-1>
ORACLE_PRIVATE_KEY=<your-oracle-private-key>
OPENAI_API_KEY=<your-openai-api-key>

# Install if needed
npm install

# Build and start
npm run build
npm start
```

**Expected Output:**
```
🔮 Starting Aletheia Oracle Service...
📋 Configuration:
   Network: Testnet
   Package ID: 0xda63488f...
✅ Event listener started successfully
✨ Oracle service is running and listening for events...
```

### 5. Setup Frontend

```bash
cd frontend

# Create .env.local
cp .env.example .env.local

# Edit .env.local
NEXT_PUBLIC_SUI_NETWORK=testnet
NEXT_PUBLIC_PACKAGE_ID=<your-package-id>
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space

# Install if needed
npm install

# Start development server
npm run dev
```

**Access at:** http://localhost:3000

---

## 📖 Complete User Flow

### Admin Creates Market

1. **Connect Wallet** on frontend
2. Click "Create New Market"
3. Fill in form:
   - Statement: "Bitcoin will reach $100k by Dec 31, 2025"
   - Category: "Crypto"
   - Close Time: When trading stops
   - Resolve Time: When oracle can resolve
   - Evidence: Supporting information
4. Click "Create Market"
5. Transaction includes:
   - Initial funding: ~700 SUI (to cover max loss)
   - Liquidity parameter: 1000 (b value)

**What Happens:**
- Contract deployed on Sui
- Evidence uploaded to Walrus
- Event emitted → Backend indexes market
- Market appears in frontend list

### Users Trade YES/NO Shares

1. Browse markets
2. See current odds (e.g., YES: 55%, NO: 45%)
3. Enter amount in SUI
4. Select YES or NO
5. Click "Buy"

**What Happens:**
- LMSR calculates exact cost: `Cost = C(q_yes + k, q_no) - C(q_yes, q_no)`
- Shares credited to user's table entry
- New probability calculated automatically
- Event emitted → Backend indexes trade
- Probability snapshot saved to MongoDB

### Real-Time Probability Updates

As users trade:
- LMSR formula: `P(YES) = e^(q_yes/b) / (e^(q_yes/b) + e^(q_no/b))`
- Prices automatically balanced
- Frontend polls backend API for probability history
- Graph shows price movement over time

### Market Resolution

**When resolve_time is reached:**

1. Any user clicks "Request Resolution"
2. Oracle service receives event
3. AI Oracle (OpenAI):
   - Fetches evidence from Walrus
   - Analyzes claim vs evidence
   - Returns verdict + confidence
4. Oracle submits resolution transaction
5. Market marked as resolved

**What Happens:**
- Winners can redeem shares 1:1 for SUI
- Losers receive nothing
- Platform pays out from balance

---

## 🧮 LMSR Economics Example

### Scenario: BTC $100k Market

**Initial State:**
```
Liquidity param (b): 1,000 SUI
Max loss: 1,000 × ln(2) = 693 SUI
Initial funding: 1,000 SUI (covers max loss + buffer)
Platform balance: 1,000 SUI
```

**Day 1: Alice buys 200 YES**
```
Cost = C(200, 0) - C(0, 0)
     = 798 - 693 = 105 SUI

Alice pays: 105 SUI
Platform balance: 1,105 SUI
New probability: YES 55%, NO 45%
```

**Day 5: Bob buys 150 NO**
```
Cost = C(200, 150) - C(200, 0)
     = 868 - 798 = 70 SUI

Bob pays: 70 SUI
Platform balance: 1,175 SUI
New probability: YES 51.2%, NO 48.8%
```

**Resolution: YES Wins**
```
Alice redeems 200 shares → 200 SUI (95 SUI profit, 90% ROI)
Bob loses → 70 SUI lost

Platform final balance: 1,175 - 200 = 975 SUI
Platform loss: 1,000 - 975 = 25 SUI (2.5%)

Much better than worst case (693 SUI max loss)!
```

---

## 📊 API Endpoints

### Backend API (Port 3001)

**Get all markets:**
```bash
GET /api/markets
```

**Get market by ID:**
```bash
GET /api/markets/:marketId
```

**Get market trades:**
```bash
GET /api/markets/:marketId/trades
```

**Get probability history:**
```bash
GET /api/markets/:marketId/probability?limit=100
```

**Get current probability:**
```bash
GET /api/markets/:marketId/probability/current
```

### Example Response
```json
{
  "probabilityYes": 5500,
  "probabilityNo": 4500,
  "timestamp": 1699564800000,
  "qYes": 200,
  "qNo": 100
}
```

---

## 🎨 Frontend Integration

### Create Market with LMSR

```typescript
const tx = new Transaction();

// Split SUI for initial funding (~700 SUI for b=1000)
const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(700_000_000_000)]);

tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::create_market`,
  arguments: [
    tx.pure.string(statement),
    tx.pure.u64(closeTime),
    tx.pure.u64(resolveTime),
    tx.pure.string(walrusCid),
    tx.pure.u64(1000), // Liquidity parameter (b)
    coin,
  ],
});
```

### Buy YES Shares

```typescript
const tx = new Transaction();
const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(amount * 1_000_000_000)]);

tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::buy_yes`,
  arguments: [
    tx.object(marketId),
    tx.pure.u64(quantity), // Number of shares
    payment,
  ],
});
```

### Get Current Probability

```typescript
const marketObj = await suiClient.getObject({
  id: marketId,
  options: { showContent: true },
});

// Calculate probability
const fields = marketObj.data.content.fields;
const qYes = parseInt(fields.q_yes);
const qNo = parseInt(fields.q_no);
const b = parseInt(fields.liquidity_param);

// Using LMSR formula
const probability = calculateProbability(qYes, qNo, b);
```

---

## 📈 Probability Graph Component

```typescript
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';

export function ProbabilityChart({ marketId }: { marketId: string }) {
  const [data, setData] = useState([]);

  useEffect(() => {
    fetch(`http://localhost:3001/api/markets/${marketId}/probability?limit=100`)
      .then(res => res.json())
      .then(snapshots => {
        const chartData = snapshots.map((s: any) => ({
          time: new Date(s.timestamp).toLocaleTimeString(),
          yes: s.probabilityYes / 100, // Convert basis points to %
          no: (10000 - s.probabilityYes) / 100,
        }));
        setData(chartData);
      });
  }, [marketId]);

  return (
    <LineChart width={600} height={300} data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="time" />
      <YAxis domain={[0, 100]} />
      <Tooltip />
      <Line type="monotone" dataKey="yes" stroke="#10b981" name="YES" />
      <Line type="monotone" dataKey="no" stroke="#ef4444" name="NO" />
    </LineChart>
  );
}
```

---

## 🔐 Environment Variables Summary

### Contracts
- No environment variables (constants in code)

### Backend
```bash
MONGODB_URI=mongodb://localhost:27017/aletheia
PORT=3001
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=<from-deployment>
```

### Oracle
```bash
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=<from-deployment>
ORACLE_CAP_ID=<from-deployment>
ORACLE_PRIVATE_KEY=<your-oracle-keypair>
OPENAI_API_KEY=<from-openai>
```

### Frontend
```bash
NEXT_PUBLIC_SUI_NETWORK=testnet
NEXT_PUBLIC_PACKAGE_ID=<from-deployment>
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space
```

---

## ✅ Testing Checklist

- [ ] Smart contracts compile successfully
- [ ] Contracts deployed to testnet
- [ ] MongoDB connected and running
- [ ] Backend API responds to health check
- [ ] Event indexer subscribing to events
- [ ] Oracle service listening for events
- [ ] Frontend loads and shows wallet connection
- [ ] Can create new market
- [ ] Market appears in list
- [ ] Can buy YES/NO shares
- [ ] Probability updates correctly
- [ ] Graph shows historical data
- [ ] Can request resolution after resolve_time
- [ ] Oracle resolves market
- [ ] Winners can redeem shares

---

## 🐛 Troubleshooting

### "Event listener not receiving events"
- Check PACKAGE_ID is correct
- Verify event type: `lmsr_simple::ResolutionRequested`
- Check Sui RPC URL is accessible

### "MongoDB connection failed"
- Ensure MongoDB is running: `mongod --dbpath /data/db`
- Check MONGODB_URI in .env
- Try: `mongo --eval "db.version()"`

### "Oracle resolution fails"
- Verify ORACLE_CAP_ID is correct
- Check oracle has sufficient SUI balance
- Ensure ORACLE_PRIVATE_KEY is valid

### "Probability calculation wrong"
- Verify q_yes and q_no are correct
- Check liquidity_param (b value)
- Math library uses 18 decimal precision

---

## 📚 Additional Resources

- **LMSR Documentation**: `contracts/LMSR_COMPLETE_SCENARIO.md`
- **Sui Documentation**: https://docs.sui.io
- **Walrus Documentation**: https://docs.walrus.site
- **Move Language**: https://move-language.github.io

---

## 🎉 Success!

If all services are running:
- ✅ Backend API on port 3001
- ✅ Oracle service listening
- ✅ Frontend on port 3000
- ✅ MongoDB indexing events

You have a fully functional LMSR prediction market platform!

**Next Steps:**
1. Deploy to mainnet
2. Add more market categories
3. Integrate with other oracles (price feeds, weather, etc.)
4. Add Nautilus TEE attestation for enhanced security
5. Implement admin dashboard
6. Add market analytics and statistics

---

**Created by:** Aletheia Team
**Last Updated:** 2025-01-12
**License:** MIT
