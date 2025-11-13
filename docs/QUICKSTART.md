# Quick Start Guide

Get Aletheia up and running in 5 minutes!

## Prerequisites

```bash
# Check Node.js version (need 18+)
node --version

# Check if Sui CLI is installed
sui --version
```

If Sui CLI is not installed:
```bash
# On macOS
brew install sui

# Or using cargo
cargo install --locked --git https://github.com/MystenLabs/sui.git --branch testnet sui
```

## Setup (2 minutes)

### 1. Clone and Setup Environment

```bash
cd /Users/preyam/repo/Aletheia

# Setup environment files
./scripts/setup-env.sh

# Install dependencies
cd frontend && npm install
cd ../oracle && npm install
```

### 2. Configure Sui Wallet

```bash
# Create new Sui address (if needed)
sui client new-address ed25519

# Check your address
sui client active-address

# Get test tokens from Discord
# Join: https://discord.gg/sui
# Use: !faucet <your-address>
```

## Deploy (2 minutes)

### 1. Deploy Smart Contracts

```bash
# From project root
./scripts/deploy.sh
```

Copy the **Package ID** from the output.

### 2. Update Environment Variables

Edit these files with your Package ID:

**Root `.env`:**
```bash
PACKAGE_ID=0x<your-package-id>
```

**`frontend/.env`:**
```bash
NEXT_PUBLIC_PACKAGE_ID=0x<your-package-id>
```

**`oracle/.env`:**
```bash
PACKAGE_ID=0x<your-package-id>
ORACLE_CAP_ID=0x<oracle-cap-from-deployment>
ORACLE_PRIVATE_KEY=<your-oracle-private-key>
OPENAI_API_KEY=<your-openai-api-key>
```

## Run (1 minute)

### 1. Start Frontend

```bash
cd frontend
npm run dev
```

Visit: http://localhost:4000

### 2. Start Oracle (in new terminal)

```bash
cd oracle
npm run dev
```

## Test It Out!

### Create Your First Market

1. Open http://localhost:4000
2. Click "Connect Wallet"
3. Click "Create New Market"
4. Fill in:
   - **Statement**: "Bitcoin will reach $100k by end of 2024"
   - **Category**: "Crypto"
   - **Close Time**: Tomorrow
   - **Resolve Time**: Next week
   - **Evidence**: "Based on current market trends..."
5. Click "Create Market"
6. Approve transaction in wallet

### Stake on a Market

1. Find a market in the list
2. Choose YES or NO
3. Enter amount (e.g., 0.1 SUI)
4. Click "Stake"
5. Approve transaction

### Watch It Resolve

1. Wait for resolve time
2. Oracle will automatically:
   - Detect the resolution request
   - Fetch evidence
   - Run AI verification
   - Submit resolution to blockchain
3. Winners can claim rewards!

## Common Issues

### "Package not found"
- Make sure you updated all `.env` files with correct Package ID
- Restart frontend after updating `.env`

### "Insufficient gas"
- Get more test SUI from Discord faucet
- Wait a few minutes between faucet requests

### Oracle not resolving
- Check oracle service is running
- Verify `ORACLE_PRIVATE_KEY` is set
- Check oracle address has gas for transactions
- Review oracle logs for errors

### Wallet won't connect
- Install Sui Wallet extension
- Switch to correct network (testnet)
- Refresh page and try again

## Next Steps

- Read [Architecture Documentation](./ARCHITECTURE.md)
- See [Deployment Guide](./DEPLOYMENT.md) for production
- Explore the codebase
- Create custom markets
- Modify AI oracle logic
- Add new features!

## Video Tutorial

Coming soon!

## Need Help?

- Check [README.md](../README.md)
- Review code comments
- Open an issue on GitHub

## Development Tips

### Hot Reload

Both frontend and oracle support hot reload:
- Frontend: Changes auto-refresh
- Oracle: Use `npm run watch` for auto-restart

### Debugging

**Frontend:**
```javascript
// Check wallet connection
console.log(account?.address);

// Check transaction result
console.log(result.digest);
```

**Oracle:**
```typescript
// Add debug logs
console.log('Market data:', market);
console.log('AI verdict:', verdict);
```

**Smart Contracts:**
```bash
# View contract events
sui client events --package $PACKAGE_ID

# Check object
sui client object <object-id>
```

### Testing

**Contracts:**
```bash
cd contracts
sui move test
```

**Frontend:**
```bash
cd frontend
npm test
```

## Clean Slate

To start fresh:

```bash
# Redeploy contracts
./scripts/deploy.sh

# Update Package IDs in .env files

# Clear browser cache
# Restart frontend and oracle
```

## Resources

- [Sui Docs](https://docs.sui.io)
- [Move Book](https://move-book.com)
- [Next.js Docs](https://nextjs.org/docs)
- [Aletheia Repo](https://github.com/yourusername/aletheia)

Ready to build the future of truth verification!
