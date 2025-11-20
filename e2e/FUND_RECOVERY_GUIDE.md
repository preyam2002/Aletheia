# Fund Recovery Guide for LMSR Markets

## Overview

This guide explains how to recover funds from LMSR prediction markets that were created during testing.

## Important Limitation

⚠️ **CRITICAL**: The current LMSR contract design has a limitation:
- **Market creators cannot withdraw their initial funding** if they didn't purchase any shares
- Only funds from **redeemed winning shares** can be recovered
- This is a known limitation that would require a contract upgrade to fix

## What You Can Recover

✅ **You CAN recover:**
- Funds from redeeming winning shares (if you bought shares and they won)
- Any shares you purchased that match the market outcome

❌ **You CANNOT recover:**
- Initial funding if you're the creator and didn't buy shares
- Funds if you have losing shares (shares that don't match the outcome)

## How to Use the Recovery Script

### Prerequisites

1. Set up your `.env` file in the `e2e/` directory with:
   ```bash
   SUI_NETWORK=testnet
   PACKAGE_ID=0x...  # Your deployed package ID
   MARKET_ID=0x...   # The market ID you want to recover funds from
   ORACLE_CAP_ID=0x...  # Required if market needs to be resolved
   SUI_TEST_PRIVATE_KEY=0x...  # Your private key in hex format
   ```

2. Install dependencies:
   ```bash
   cd e2e
   npm install
   ```

### Running the Script

```bash
npm run recover-funds
```

Or with environment variables:
```bash
MARKET_ID=0xb6a5e3c60a22a08bc2a2fb50768bfc0e12ebbe62b927c1ff9c1cf96623d94604 npm run recover-funds
```

### What the Script Does

1. **Checks Market State**: Displays current market information including:
   - Balance locked in the market
   - Whether the market is resolved
   - Resolve time and close time
   - Number of shares sold

2. **Resolves Market** (if needed):
   - If the market is past its `resolve_time` but not yet resolved
   - Requests resolution
   - Resolves the market (requires `ORACLE_CAP_ID`)
   - ⚠️ You need to determine the correct outcome (YES/NO)

3. **Attempts Redemption**:
   - Tries to redeem any winning shares you have
   - If successful, you'll receive SUI back
   - If you don't have winning shares, you'll see an error

## Example Output

```
🔍 Fund Recovery Tool for LMSR Markets
=====================================

Network: testnet
Market ID: 0xb6a5e3c60a22a08bc2a2fb50768bfc0e12ebbe62b927c1ff9c1cf96623d94604
Your Address: 0x...

📊 Step 1: Checking market state...
   Statement: Bitcoin will reach $100,000 by end of 2024
   Creator: 0x...
   Is Resolved: false
   Total Balance: 0.001 SUI
   Initial Cost: 0.000693 SUI
   YES Shares Sold: 100
   NO Shares Sold: 50
   ✅ Market is closed
   ✅ Resolve time has passed

📢 Step 2: Requesting resolution...
   ✅ Resolution requested

⚖️  Step 3: Resolving market...
   ✅ Market resolved to: YES

💰 Step 4: Attempting to redeem shares...
   ✅ Successfully redeemed: 0.0005 SUI
```

## Troubleshooting

### "ORACLE_CAP_ID is required"
- You need the Oracle Capability object ID to resolve markets
- This was created when the package was deployed
- Check your deployment transaction or `.env` file

### "You don't have any winning shares to redeem"
- This means you either:
  - Don't have any shares in this market
  - Have shares that don't match the outcome (losing shares)
  - Are the creator who didn't buy shares (initial funding cannot be recovered)

### "Market cannot be resolved yet"
- The market's `resolve_time` hasn't passed yet
- Wait until the resolve time, or check if you set the resolve time correctly

### "NotWinner" error
- You tried to redeem but don't have winning shares
- Only shares matching the market outcome can be redeemed

## Understanding Market Balances

When you create a market:
- You provide `initial_funding` (e.g., 0.001 SUI)
- This goes into `market.balance`
- Users buy shares and their payments also go into `market.balance`
- When resolved, only winners can redeem (1:1 payout for winning shares)
- The remaining balance stays in the market (this is the "stuck" money)

## Future Improvements

To fix the limitation, the contract would need:
1. A function to allow creators to withdraw initial funding (with conditions)
2. A function to close/cancel markets before resolution
3. Better fund recovery mechanisms

These would require a contract upgrade, which is not possible for already-deployed immutable contracts.

## Getting Help

If you need help:
1. Check the market on SuiScan: `https://suiscan.xyz/testnet/object/{MARKET_ID}`
2. Verify your shares by checking transaction history
3. Ensure you have the correct `ORACLE_CAP_ID` if resolving markets





