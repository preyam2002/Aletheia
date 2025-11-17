# 🔮 Oracle System Quick Start Guide

This guide will help you quickly set up and use the multi-oracle system for Aletheia prediction markets.

## 📋 Table of Contents

1. [Overview](#overview)
2. [Setup](#setup)
3. [Creating Oracles](#creating-oracles)
4. [Admin Pages](#admin-pages)
5. [Using Multi-Oracle Sealed Orders](#using-multi-oracle-sealed-orders)
6. [API Usage](#api-usage)

## 🎯 Overview

The multi-oracle system provides:
- **Multiple Oracle Types**: AI, Admin, and Hybrid oracles
- **Consensus-Based Voting**: Configurable vote requirements and consensus thresholds
- **Multi-Oracle Encryption**: Orders encrypted separately for each oracle (SEAL)
- **Admin Metrics**: Comprehensive tracking of liquidity, P/L, fees, and risk
- **Oracle Performance**: Real-time tracking of accuracy, response time, and trust scores

## 🚀 Setup

### 1. Seed Initial Oracles

Run the seed script to create sample oracles for development/testing:

```bash
cd backend
npm run seed:oracles
```

This creates:
- 3 AI Oracles (GPT-4, Claude, Gemini)
- 1 Super Admin Oracle
- 1 Hybrid Oracle (AI + Human)

**Important**: Update oracle addresses with actual Sui addresses before production!

### 2. Start Backend Server

```bash
cd backend
npm run dev
```

The backend will be available at `http://localhost:3001`

### 3. Start Frontend

```bash
cd frontend
npm run dev
```

The frontend will be available at `http://localhost:3000`

## 🎨 Creating Oracles

### Via Admin UI

1. Navigate to **Admin > Oracle Management** (`/admin/oracles`)
2. Click **"Create New Oracle"**
3. Fill in the form:
   - **Name**: Oracle display name
   - **Type**: AI / Admin / Hybrid
   - **Address**: Sui wallet address
   - **Description**: Brief description
   - **Specializations**: Comma-separated categories
   - **AI Model** (for AI/Hybrid): Model identifier
   - **API Endpoint** (for AI/Hybrid): API URL
   - **Stake Amount**: Amount to stake (in SUI)
4. Click **"Create Oracle"**

### Via API

```bash
curl -X POST http://localhost:3001/api/oracles/create \
  -H "Content-Type: application/json" \
  -d '{
    "name": "My Oracle",
    "type": "ai",
    "address": "0x...",
    "description": "Description here",
    "aiModel": "gpt-4",
    "apiEndpoint": "https://api.openai.com/v1/chat/completions",
    "specializations": ["politics", "sports"],
    "stakeAmount": 1000000000000
  }'
```

## 📊 Admin Pages

### 1. Admin Dashboard (`/admin/dashboard`)

Comprehensive analytics dashboard with tabs:
- **Overview**: Quick stats, monthly performance, P/L breakdown
- **Liquidity**: Provision tracking with individual ROI
- **Fees**: Fee generation metrics and trends
- **Markets**: Market creation and performance stats
- **Oracle**: Resolution accuracy and performance (if you're an oracle)
- **Risk**: Drawdown, Sharpe ratio, win rate, recommendations

### 2. Oracle Management (`/admin/oracles`)

- View all oracles with filtering and sorting
- Create new oracles (AI/Admin/Hybrid)
- Activate/Deactivate oracles
- View oracle statistics and performance
- Edit oracle configurations

### 3. Oracle Resolutions (`/admin/resolutions`)

For oracle operators to vote on market resolutions:
- View pending resolutions
- Submit opinions with:
  - Vote: YES / NO / UNDECIDED
  - Confidence: 0-100%
  - Reasoning: Detailed explanation
  - Evidence: Optional links/sources
- View other oracle opinions
- Track voting progress and deadlines

## 🔒 Using Multi-Oracle Sealed Orders

### In the UI

1. Navigate to a market page
2. Find the **"Place Sealed Order"** section
3. **Select Oracles**:
   - Top 3 oracles are auto-selected by trust score
   - Click to select/deselect oracles
   - More oracles = better redundancy
4. Fill in order details:
   - Order Type: Buy / Sell
   - Outcome: YES / NO
   - Limit Price: Target probability (%)
   - Amount: SUI to trade
   - Expiration: How long the order is valid
   - Reveal Time: When to reveal order details
5. Click **"Place Sealed Order"**
6. Order is encrypted separately for each selected oracle

### How It Works

```
User Order
    ↓
Encrypt for Oracle 1 (SEAL)
Encrypt for Oracle 2 (SEAL)
Encrypt for Oracle 3 (SEAL)
    ↓
Store all encrypted versions
    ↓
Each oracle can decrypt their version
    ↓
Oracles match orders at specified time
```

## 🔧 API Usage

### Get Active Oracles

```bash
GET /api/oracles?isActive=true&sortBy=trust
```

### Get Pending Resolutions (for an oracle)

```bash
GET /api/oracle-resolutions/pending/:oracleAddress
```

### Submit Oracle Opinion

```bash
POST /api/oracle-resolutions/:resolutionId/submit-opinion
Content-Type: application/json

{
  "oracleAddress": "0x...",
  "vote": true,  // true=YES, false=NO, null=UNDECIDED
  "confidence": 85,
  "reasoning": "Based on reliable sources...",
  "evidence": "https://..."
}
```

### Get Admin Metrics

```bash
GET /api/admin-metrics/:adminAddress
```

### Create Sealed Order

```bash
POST /api/sealed-orders/create
Content-Type: application/json

{
  "marketId": "market-123",
  "userAddress": "0x...",
  "oracleEncryptions": [
    {
      "oracleAddress": "0x...",
      "oracleName": "GPT-4 Oracle",
      "encryptedData": "base64...",
      "encryptionKey": "base64...",
      "metadata": { ... }
    },
    // ... more oracle encryptions
  ],
  "revealTime": "resolution",
  "expiresIn": 24
}
```

## 📈 Oracle Performance Metrics

Oracles are tracked on:
- **Trust Score** (0-100): Based on accuracy rate
- **Accuracy Rate**: % of correct resolutions
- **Response Time**: Average time to submit opinion
- **Total Resolutions**: Number of markets resolved
- **Fees Earned**: Total oracle fees collected

The system automatically calculates these metrics and updates trust scores.

## 🎯 Best Practices

### For Oracle Operators

1. **Respond Promptly**: Faster response times improve your metrics
2. **Provide Evidence**: Always include sources for your opinions
3. **Be Accurate**: Accuracy directly affects trust score
4. **Explain Reasoning**: Detailed reasoning helps consensus

### For Users

1. **Select Multiple Oracles**: Use 3+ oracles for redundancy
2. **Check Trust Scores**: Higher trust = more reliable
3. **Review Specializations**: Choose oracles specialized in the market category
4. **Monitor Deadlines**: Submit votes before deadline

### For Admins

1. **Monitor Performance**: Regularly review oracle metrics
2. **Deactivate Poor Performers**: Remove low-accuracy oracles
3. **Balance Oracle Types**: Mix AI, Admin, and Hybrid oracles
4. **Track Admin Metrics**: Monitor your liquidity and P/L

## 🔐 Security Notes

- All sealed orders are encrypted with SEAL (identity-based encryption)
- Each oracle receives a separate encrypted copy
- Oracles cannot see other encrypted versions
- Only the designated oracle can decrypt their version
- Orders remain private until reveal time

## 🆘 Troubleshooting

### No Oracles Available
- Run `npm run seed:oracles` to create sample oracles
- Or create oracles via the admin UI

### Oracle Voting Not Working
- Check that oracle is active
- Verify oracle address matches connected wallet
- Ensure voting deadline hasn't passed

### Encryption Failing
- Verify oracle addresses are valid Sui addresses
- Check SEAL configuration
- Ensure suiClient is properly initialized

## 📚 Additional Resources

- [Full Multi-Oracle Documentation](./MULTI_ORACLE_SYSTEM.md)
- [SEAL Encryption Guide](./backend/docs/seal-encryption.md)
- [API Reference](./backend/docs/api-reference.md)

---

**Need Help?** Check the logs or open an issue on GitHub.
