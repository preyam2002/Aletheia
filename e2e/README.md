# Aletheia E2E Tests

End-to-end tests that interact with **REAL** deployed contracts on Sui testnet. No mocks, no fake data - these tests perform actual blockchain transactions.

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd e2e
npm install
```

### 2. Configure Environment

Copy the example env file:
```bash
cp .env.example .env
```

Edit `.env` and set:
- `PACKAGE_ID` - Your deployed package ID (from DEPLOYMENT_COMPLETE.md)
- `TREASURY_ID` - MarketTokenTreasury object ID (see finding it below)
- `ORACLE_CAP_ID` - OracleCapability object ID (from DEPLOYMENT_COMPLETE.md)
- `SUI_TEST_PRIVATE_KEY` - Test wallet private key in hex format

### 3. Get Test Wallet Private Key

```bash
# Option 1: Export existing address
sui keytool export <your-address>

# Option 2: Create new test address
sui client new-address ed25519
sui keytool export <new-address>
```

### 4. Ensure Test Wallet Has SUI

```bash
# Check balance
sui client gas

# Request testnet tokens if needed
# Visit Sui Discord: https://discord.com/channels/916379725201563759/971488439931392130
```

### 5. Find Treasury ID

The Treasury ID is created when you first deploy. To find it:

```bash
# Option 1: Check deployment transaction
sui client transaction <deployment-tx-digest> --json | grep MarketTokenTreasury

# Option 2: Query owned objects
sui client objects --json | grep -A 10 MarketTokenTreasury

# Option 3: Use Sui Explorer
# Visit: https://suiscan.xyz/testnet/object/<PACKAGE_ID>
# Look for objects of type: <PACKAGE_ID>::market_tokens::MarketTokenTreasury
```

Or use the helper script:
```bash
npm run setup
```

### 6. Run Tests

```bash
# Run all E2E tests
npm test

# Or run specific test
npm run test:market
```

## 📋 Test Coverage

The E2E test suite covers:

- ✅ **Create Market** - Creates a real prediction market on-chain
- ✅ **Buy YES Tokens** - Purchases YES tokens via AMM with real SUI
- ✅ **Buy NO Tokens** - Purchases NO tokens via AMM with real SUI  
- ✅ **Verify Market State** - Checks market data, pools, and odds
- ✅ **Transaction Verification** - Confirms all transactions on-chain

## 🔍 What Gets Tested

### Market Creation
- Creates a market with real parameters
- Initializes YES/NO liquidity pools
- Emits MarketCreated event
- Returns market object ID

### Token Trading
- Swaps SUI for YES tokens via AMM
- Swaps SUI for NO tokens via AMM
- Updates pool reserves correctly
- Emits StakePlaced events

### State Verification
- Reads market object from blockchain
- Verifies pool states and reserves
- Checks market metadata
- Validates timestamps and IDs

## ⚠️ Important Notes

- **Real Transactions**: These tests perform REAL blockchain transactions on testnet
- **Permanent**: Transactions are permanent (use testnet only!)
- **Cost**: Each test uses real SUI tokens (small amounts)
- **Network**: Configured for Sui testnet by default
- **No Mocks**: All interactions are with real deployed contracts

## 🐛 Troubleshooting

### "PACKAGE_ID not set"
- Ensure `.env` file exists and has `PACKAGE_ID` set
- Copy from `DEPLOYMENT_COMPLETE.md` or deployment output

### "TREASURY_ID not set"
- Find Treasury ID using methods above
- Treasury is created during initial deployment
- If missing, you may need to create it first

### "Insufficient balance"
- Ensure test wallet has at least 0.5 SUI
- Request testnet tokens from Sui Discord
- Check balance: `sui client gas`

### "Transaction failed"
- Check transaction on Sui Explorer
- Verify all object IDs are correct
- Ensure market hasn't closed yet
- Check gas budget is sufficient

## 📊 Example Output

```
🧪 Aletheia E2E Test Suite
==========================

Network: testnet
Package ID: 0xda63488f893c08a4029071dffdc131e7c9293ef2adbb46abdabef213aea2ecc2
Test Address: 0x1234...

📝 Test 1: Creating a prediction market...
   Current balance: 1.5 SUI
   ⏳ Waiting for transaction: ABC123...
   ✅ Transaction confirmed
   ✅ Market created: 0x5678...

💰 Test 2: Buying YES tokens...
   YES Pool ID: 0x9abc...
   ⏳ Waiting for transaction: DEF456...
   ✅ Transaction confirmed
   ✅ YES tokens purchased

✅ All E2E tests passed!
```

## 🔗 Useful Links

- [Sui Explorer](https://suiscan.xyz/testnet)
- [Sui Documentation](https://docs.sui.io)
- [Deployment Guide](../DEPLOYMENT_COMPLETE.md)


