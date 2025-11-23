# Aletheia Setup Instructions

This guide will help you configure and run Aletheia locally.

---

## 📋 Prerequisites

- Node.js 20+ installed
- MongoDB installed and running
- Sui CLI installed
- Sui wallet with testnet SUI tokens
- OpenAI API key

---

## 🔧 Configuration Steps

### 1. Frontend Configuration

Create `frontend/.env.local`:

```bash
# Copy from example
cp frontend/.env.example frontend/.env.local
```

Then edit `frontend/.env.local` with these values:

```env
NEXT_PUBLIC_SUI_NETWORK=testnet
NEXT_PUBLIC_SUI_RPC_URL=https://fullnode.testnet.sui.io:443

# From contracts/Move.lock
NEXT_PUBLIC_PACKAGE_ID=0x9b69167fc7e63c7af2fe456532bde1b009b16ba93141ef9d488d0fed419ae1c4

# Get these from deployment output (see Step 4)
NEXT_PUBLIC_COMMENT_REGISTRY_ID=<FILL_IN_AFTER_DEPLOYMENT>
NEXT_PUBLIC_TREASURY_ID=<FILL_IN_AFTER_DEPLOYMENT>

NEXT_PUBLIC_API_URL=http://localhost:4001

NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space

# Your oracle wallet address (see Step 3)
NEXT_PUBLIC_ORACLE_ADDRESS=<FILL_IN>
```

---

### 2. Backend Configuration

Create `backend/.env`:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```env
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=0x9b69167fc7e63c7af2fe456532bde1b009b16ba93141ef9d488d0fed419ae1c4

MONGODB_URI=mongodb://localhost:27017/aletheia

PORT=4001
NODE_ENV=development

POLLING_INTERVAL_MS=5000

# Oracle Configuration
# Set to 'nautilus' to use Nautilus oracle (AWS Nitro Enclave-based)
# Set to 'backend' (default) to use standalone backend oracle service
ORACLE_TYPE=backend

# Required if ORACLE_TYPE=nautilus
# ORACLE_PRIVATE_KEY=<YOUR_ORACLE_PRIVATE_KEY>
# NAUTILUS_PROXY_URL=http://localhost:8080
# NAUTILUS_ORACLE_CAP_ID=<ORACLE_CAP_ID>
# NAUTILUS_REGISTRY_ID=<REGISTRY_ID>

# Your oracle wallet address
ORACLE_ADDRESS=<FILL_IN>

LOG_LEVEL=info
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

---

### 3. Oracle Configuration

Create `oracle/.env`:

```bash
cp oracle/.env.example oracle/.env
```

Edit `oracle/.env`:

```env
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=0x9b69167fc7e63c7af2fe456532bde1b009b16ba93141ef9d488d0fed419ae1c4

# Get these from your Sui wallet
# Run: sui client active-address
ORACLE_PRIVATE_KEY=<YOUR_ORACLE_PRIVATE_KEY>

# Get after running scripts/find-oracle-cap.ts
ORACLE_CAP_ID=<FILL_IN_AFTER_FINDING_CAP>

POLLING_INTERVAL_MS=5000
AUTO_RESOLUTION_INTERVAL_MS=30000

# Get from: https://platform.openai.com/api-keys
OPENAI_API_KEY=<YOUR_OPENAI_API_KEY>

WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space

MONGODB_URI=mongodb://localhost:27017/aletheia
```

---

### 4. Find Oracle Capability ID

After configuring the oracle private key, run:

```bash
cd oracle
npm install
npx tsx scripts/find-oracle-cap.ts
```

This will output your `ORACLE_CAP_ID`. Add it to `oracle/.env`.

---

### 5. Find Comment Registry and Treasury IDs

Check the deployment output or run:

```bash
cd contracts
sui client objects | grep CommentRegistry
sui client objects | grep ProtocolTreasury
```

Add these IDs to `frontend/.env.local`.

---

### 6. Start Services

#### Terminal 1 - MongoDB
```bash
mongod
```

#### Terminal 2 - Backend
```bash
cd backend
npm install
npm run dev
```

#### Terminal 3 - Oracle
```bash
cd oracle
npm install
npm run dev
```

#### Terminal 4 - Frontend
```bash
cd frontend
npm install
npm run dev
```

---

### 7. Access the App

Open http://localhost:3000 in your browser.

---

## 🔍 Verify Everything Works

1. **Connect Wallet** - Connect your Sui wallet
2. **Create Market** - Create a test market with claim and evidence
3. **Trade** - Buy YES/NO shares
4. **Wait for Resolution** - Oracle should automatically resolve after resolve_time
5. **Redeem** - Winners can claim their earnings

---

## 🐛 Troubleshooting

### Oracle not resolving markets
- Check `OPENAI_API_KEY` is set correctly
- Check `ORACLE_CAP_ID` is correct
- Check MongoDB is running
- Check oracle logs for errors

### Frontend can't connect to contracts
- Verify `NEXT_PUBLIC_PACKAGE_ID` matches deployed package
- Check `NEXT_PUBLIC_COMMENT_REGISTRY_ID` and `NEXT_PUBLIC_TREASURY_ID`
- Make sure you're on testnet

### Backend not indexing events
- Check MongoDB connection
- Verify `PACKAGE_ID` is correct
- Check backend logs

---

## 📚 Additional Scripts

### Create Treasury (if missing)
```bash
cd scripts
npx tsx create-treasury-manual.ts
```

### Add Oracle Key (if needed)
```bash
cd scripts
npx tsx add-oracle-key.ts
```

---

## ✅ You're Ready!

Once all services are running and configured, Aletheia should be fully operational.

For more details, check:
- `docs/DEPLOYMENT_GUIDE.md`
- `docs/SEAL_INTEGRATION_GUIDE.md`
- `docs/TESTING_GUIDE.md`
