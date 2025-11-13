# Deployment Guide

This guide walks you through deploying Aletheia to Sui testnet or mainnet.

## Prerequisites

1. **Sui CLI** - Install from [Sui docs](https://docs.sui.io/build/install)
2. **Node.js 18+** - For frontend and oracle
3. **Sui Wallet** - Browser extension for testing
4. **Test SUI tokens** - Get from [Sui testnet faucet](https://discord.gg/sui)

## Step 1: Setup Environment

```bash
# Run the setup script
./scripts/setup-env.sh

# Or manually copy env files
cp .env.example .env
cp frontend/.env.example frontend/.env
cp oracle/.env.example oracle/.env
```

## Step 2: Configure Sui Wallet

```bash
# Check active address
sui client active-address

# Check balance
sui client gas

# Request test tokens (testnet only)
# Visit Discord: https://discord.gg/sui
# Use command: !faucet <your-address>
```

## Step 3: Deploy Smart Contracts

### Automated Deployment

```bash
./scripts/deploy.sh
```

### Manual Deployment

```bash
cd contracts

# Build contracts
sui move build

# Test contracts (optional)
sui move test

# Deploy to testnet
sui client publish --gas-budget 100000000

# For mainnet, switch network first
sui client switch --env mainnet
sui client publish --gas-budget 500000000
```

### After Deployment

1. Copy the **Package ID** from deployment output
2. Update all `.env` files with the Package ID:
   - Root `.env`: `PACKAGE_ID=0x...`
   - `frontend/.env`: `NEXT_PUBLIC_PACKAGE_ID=0x...`
   - `oracle/.env`: `PACKAGE_ID=0x...`

3. Save the **Oracle Capability ID** (shared object created during deployment)
   - Update `oracle/.env`: `ORACLE_CAP_ID=0x...`

## Step 4: Deploy Frontend

### Local Development

```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:4000`

### Production (Vercel)

```bash
cd frontend

# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables in Vercel dashboard:
# - NEXT_PUBLIC_SUI_NETWORK=testnet
# - NEXT_PUBLIC_SUI_RPC_URL=https://fullnode.testnet.sui.io:443
# - NEXT_PUBLIC_PACKAGE_ID=<your-package-id>
# - NEXT_PUBLIC_WALRUS_API_URL=https://api.walrus.site
```

## Step 5: Run Oracle Service

### Local Development

```bash
cd oracle
npm install

# Configure oracle wallet private key
# IMPORTANT: Never commit this key!
# Generate a new address for oracle: sui client new-address ed25519
# Export private key and add to oracle/.env

npm run dev
```

### Production (Server)

```bash
# On your server
cd oracle
npm install
npm run build

# Run with PM2 or systemd
pm2 start dist/index.js --name aletheia-oracle
```

## Step 6: Integrate Walrus Storage

1. Sign up for Walrus beta access
2. Get API credentials
3. Update `.env` files with Walrus API URL and keys
4. Update frontend upload functionality to use real Walrus API

## Step 7: Integrate Seal Attestations

1. Sign up for Seal service
2. Get API key
3. Update oracle service to create attestations:
   - On market creation
   - On evidence upload
   - On oracle resolution

## Step 8: Integrate Nautilus Automation

1. Create Nautilus account
2. Configure automation rules:
   - Monitor for `ResolutionRequested` events
   - Trigger oracle verification
   - Schedule periodic checks
3. Update oracle service with Nautilus webhooks

## Verification

### Check Contract Deployment

```bash
# View on Sui Explorer
open "https://suiscan.xyz/testnet/object/$PACKAGE_ID"

# Or query via CLI
sui client object $PACKAGE_ID
```

### Test Market Creation

1. Connect wallet in frontend
2. Create a test market
3. Check transaction on Sui Explorer
4. Verify market appears in Market List

### Test Staking

1. Find an active market
2. Stake SUI on YES or NO
3. Verify stake ticket received
4. Check odds update

### Test Oracle Resolution

1. Create market with short resolve time
2. Wait for resolve time to pass
3. Trigger resolution request
4. Check oracle service logs
5. Verify market resolved on-chain

## Troubleshooting

### Contract Build Fails

```bash
# Update Sui CLI
cargo install --locked --git https://github.com/MystenLabs/sui.git --branch testnet sui

# Clean and rebuild
cd contracts
sui move clean
sui move build
```

### Frontend Connection Issues

- Check wallet is connected
- Verify correct network (testnet/mainnet)
- Check Package ID is correct in `.env`
- Clear browser cache and reconnect wallet

### Oracle Not Resolving

- Verify Oracle Capability ID is correct
- Check oracle has sufficient SUI for gas
- Review oracle service logs
- Verify event subscription is active

### Out of Gas

```bash
# Get more test SUI
# Join Sui Discord: https://discord.gg/sui
# Request from faucet: !faucet <address>

# For mainnet, purchase SUI from exchange
```

## Security Notes

- **Never commit private keys** to version control
- Use separate addresses for oracle (not your main wallet)
- Test thoroughly on testnet before mainnet deployment
- Monitor oracle service and set up alerts
- Regularly rotate API keys
- Use hardware wallet for high-value deployments

## Monitoring

### Contract Events

```bash
# Subscribe to events
sui client subscribe-event \
  --filter 'MoveEventType: "$PACKAGE_ID::market::MarketCreated"'
```

### Oracle Health

- Monitor oracle service uptime
- Set up logging/alerting (Datadog, Sentry)
- Track resolution success rate
- Monitor gas usage

## Upgrading

### Smart Contracts

Sui Move contracts are immutable once deployed. To upgrade:
1. Deploy new version of contracts
2. Update Package ID in all services
3. Migrate data if necessary (via admin functions)

### Frontend

```bash
cd frontend
git pull
npm install
npm run build
vercel --prod
```

### Oracle

```bash
cd oracle
git pull
npm install
npm run build
pm2 restart aletheia-oracle
```

## Resources

- [Sui Documentation](https://docs.sui.io)
- [Walrus Docs](https://docs.walrus.site)
- [Seal Docs](https://docs.seal.storage)
- [Nautilus Docs](https://docs.nautilus.xyz)
- [Aletheia Issues](https://github.com/yourusername/aletheia/issues)
