# Nautilus Setup Guide

## Quick Answer: Current Oracle Setup (Recommended)

The **current oracle service** (Node.js, no TEE) is already implemented and is what you need for development/testing. Here's how to set it up:

## Step 1: Install Dependencies

```bash
cd oracle
npm install
```

## Step 2: Create Environment File

Create `oracle/.env` with the following variables:

```bash
# Sui Network Configuration
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=0x<your-package-id>

# Oracle Wallet
# Generate with: sui client new-address ed25519
# Export with: sui keytool export <address>
ORACLE_PRIVATE_KEY=suiprivkey1<your-private-key>

# Oracle Capability (from contract deployment)
ORACLE_CAP_ID=0x<your-oracle-cap-id>

# OpenAI API Key (for AI analysis)
OPENAI_API_KEY=sk-<your-openai-api-key>

# MongoDB (for cursor tracking)
MONGODB_URI=mongodb://localhost:27017/aletheia
# Or use MongoDB Atlas:
# MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/aletheia

# Optional: Polling interval (default: 5000ms)
POLLING_INTERVAL_MS=5000
```

## Step 3: Generate Oracle Wallet

If you don't have an oracle wallet yet:

```bash
# Create new address
sui client new-address ed25519

# Export private key (use the address from above)
sui keytool export <your-oracle-address>

# Copy the private key to ORACLE_PRIVATE_KEY in .env
```

## Step 4: Fund Oracle Wallet

The oracle needs SUI for gas fees:

```bash
# Check balance
sui client gas --address <your-oracle-address>

# Transfer SUI if needed (from your main wallet)
sui client transfer-sui \
  --to <your-oracle-address> \
  --amount 1000000000
```

## Step 5: Transfer Oracle Capability

If you deployed the contracts with a different address, transfer the Oracle Capability:

```bash
sui client transfer \
  --object-id <ORACLE_CAP_ID> \
  --to <your-oracle-address>
```

## Step 6: Setup MongoDB (Optional but Recommended)

### Option A: Local MongoDB

```bash
# Install MongoDB (macOS)
brew install mongodb-community

# Start MongoDB
brew services start mongodb-community

# Or run manually
mongod --config /usr/local/etc/mongod.conf
```

### Option B: MongoDB Atlas (Cloud)

1. Sign up at https://www.mongodb.com/cloud/atlas
2. Create a free cluster
3. Get connection string
4. Add to `MONGODB_URI` in `.env`

## Step 7: Build and Run

```bash
# Build TypeScript
npm run build

# Run in development mode (with auto-reload)
npm run dev

# Or run in production mode
npm start
```

## Step 8: Verify It's Working

You should see output like:

```
🔮 Starting Aletheia Oracle Service...
📋 Configuration:
   Network: Testnet
   Package ID: 0x...
📦 Connecting to MongoDB for cursor storage...
✅ Successfully connected to MongoDB!
[AI ORACLE] Initializing AIOracleService...
   OpenAI API Key: SET
[AI ORACLE] AIOracleService initialized
🔧 [RESOLUTION] Initializing ResolutionService...
✅ [RESOLUTION] ResolutionService initialized
👂 Listening for events...
```

## What the Oracle Does

Once running, the oracle automatically:

1. ✅ Listens for `ResolutionRequested` events on Sui
2. ✅ Fetches evidence from Walrus storage
3. ✅ Decrypts evidence using Seal
4. ✅ Analyzes claim vs evidence using OpenAI GPT-4
5. ✅ Submits resolution to blockchain
6. ✅ Handles early resolution requests
7. ✅ Auto-distributes winnings after resolution

---

## Optional: Nautilus TEE Setup (Production Enhancement)

**Note**: This is an **optional enhancement** for production. The current oracle works fine without it.

### What is Nautilus TEE?

Nautilus runs the oracle in an **AWS Nitro Enclave** (Trusted Execution Environment) to provide:

- Cryptographic proof of execution
- Tamper-resistant computation
- Hardware-based trust

### Prerequisites

- AWS account
- EC2 instance with Nitro Enclaves enabled
- Docker installed
- AWS Nitro CLI

### Step 1: Launch EC2 Instance

```bash
aws ec2 run-instances \
  --image-id ami-<your-ami-id> \
  --instance-type c5.xlarge \
  --enclave-options 'Enabled=true' \
  --key-name <your-key-pair> \
  --security-group-ids <your-sg-id>
```

### Step 2: Install Nitro CLI

On the EC2 instance:

```bash
# Amazon Linux 2
sudo amazon-linux-extras install aws-nitro-enclaves-cli

# Or Ubuntu
sudo apt-get update
sudo apt-get install aws-nitro-enclaves-cli
```

### Step 3: Build Enclave Image

You'll need to rewrite the oracle in Rust or Go (TEE-compatible languages):

```bash
# Build Docker image
docker build -t oracle:latest -f Dockerfile.enclave .

# Build enclave image
nitro-cli build-enclave \
  --docker-uri oracle:latest \
  --output-file oracle.eif
```

### Step 4: Run Enclave

```bash
# Start enclave
nitro-cli run-enclave \
  --eif-path oracle.eif \
  --cpu-count 2 \
  --memory 512

# Check status
nitro-cli describe-enclaves
```

### Step 5: Update Smart Contracts

Add attestation verification to your Move contracts (see `docs/NAUTILUS_INTEGRATION.md` for details).

---

## Troubleshooting

### Oracle Not Starting

**Error: PACKAGE_ID is not set**

- Make sure `PACKAGE_ID` is in `oracle/.env`
- Get it from your contract deployment output

**Error: ORACLE_PRIVATE_KEY not set**

- Generate a new address: `sui client new-address ed25519`
- Export key: `sui keytool export <address>`
- Add to `.env` as `ORACLE_PRIVATE_KEY=suiprivkey1...`

**Error: Failed to connect to MongoDB**

- Start MongoDB locally: `brew services start mongodb-community`
- Or use MongoDB Atlas and update `MONGODB_URI`

### Oracle Not Processing Events

- Check that `PACKAGE_ID` matches your deployed contracts
- Verify oracle wallet has SUI for gas: `sui client gas --address <oracle-address>`
- Check that Oracle Capability is transferred to oracle address
- Look for errors in oracle logs

### OpenAI API Errors

- Verify `OPENAI_API_KEY` is correct
- Check API key has credits/quota
- Ensure network can reach OpenAI API

---

## Summary

**For Development/Testing:**

- ✅ Use current Node.js oracle (no TEE needed)
- ✅ Simple setup, works immediately
- ✅ All features functional

**For Production:**

- 🔒 Consider Nautilus TEE for enhanced security
- 🔒 Requires AWS infrastructure
- 🔒 More complex but provides cryptographic guarantees

The current oracle is **fully functional** and ready to use! Nautilus is an optional security enhancement for production deployments.



