# Multi-Oracle System Documentation

## 🎯 Overview

This document describes the comprehensive multi-oracle system implemented for the Aletheia prediction markets platform. The system supports multiple oracle types (AI and Admin), oracle voting for market resolution, admin metrics tracking, and multi-oracle sealed order encryption.

---

## 📋 Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Backend Components](#backend-components)
3. [API Endpoints](#api-endpoints)
4. [Oracle Types](#oracle-types)
5. [Resolution Voting System](#resolution-voting-system)
6. [Admin Metrics & Dashboard](#admin-metrics--dashboard)
7. [Multi-Oracle Sealed Orders](#multi-oracle-sealed-orders)
8. [Frontend Integration Guide](#frontend-integration-guide)
9. [Usage Examples](#usage-examples)

---

## 🏗️ Architecture Overview

### Key Features

✅ **Multiple Oracle Support** - AI oracles, Admin oracles, and Hybrid
✅ **Oracle Voting System** - Consensus-based market resolution
✅ **Admin Metrics Tracking** - Liquidity, P&L, fees, performance
✅ **Multi-Oracle Sealed Orders** - Orders encrypted for multiple oracles
✅ **Configurable Oracles** - Easy add/remove/manage oracles
✅ **Trust Scoring** - Oracle accuracy and reliability tracking

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                   MULTI-ORACLE SYSTEM                        │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Oracle     │  │   Oracle     │  │    Admin     │      │
│  │ Management   │  │  Resolution  │  │   Metrics    │      │
│  │    Model     │  │    Model     │  │    Model     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│         │                  │                  │              │
│         └──────────────────┴──────────────────┘              │
│                            │                                 │
│         ┌──────────────────┴──────────────────┐             │
│         │                                      │             │
│    ┌────▼────┐  ┌────────────┐  ┌────────────▼───┐         │
│    │ Oracles │  │  Oracle    │  │  Admin Metrics │         │
│    │   API   │  │Resolutions │  │      API       │         │
│    │         │  │    API     │  │                │         │
│    └─────────┘  └────────────┘  └────────────────┘         │
│                                                               │
│  ┌───────────────────────────────────────────────────────┐  │
│  │         Multi-Oracle Sealed Orders Support             │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🗄️ Backend Components

### 1. Oracle Model (`/backend/src/models/Oracle.ts`)

Stores oracle configuration and metrics.

**Fields:**
- `oracleId` - Unique identifier
- `name` - Oracle display name
- `type` - 'ai' | 'admin' | 'hybrid'
- `address` - SUI wallet address
- `aiModel` - AI model name (GPT-4, Claude, etc.)
- `isActive` - Current status
- `trustScore` - 0-100 based on accuracy
- `totalResolutions` - Number of markets resolved
- `correctResolutions` - Accurate resolutions
- `accuracyRate` - Calculated percentage
- `specializations` - Categories they excel in
- `permissions` - What actions they can perform
- `stakes` - Amount staked for accountability

**Auto-calculated:**
- Accuracy rate updates on save
- Trust score adjusts based on performance

### 2. Oracle Resolution Model (`/backend/src/models/OracleResolution.ts`)

Manages voting and consensus for market resolution.

**Fields:**
- `resolutionId` - Unique identifier
- `marketId` - Associated market
- `marketStatement` - Question being resolved
- `requestedBy` - Address of requester
- `votingDeadline` - When voting closes
- `status` - 'pending' | 'voting' | 'resolved' | 'disputed' | 'cancelled'
- `requiredVotes` - Minimum votes needed (default: 3)
- `requiredConsensus` - Agreement percentage (default: 75%)
- `opinions[]` - Array of oracle votes
- `finalResolution` - Outcome after consensus

**Opinion Structure:**
```typescript
{
  oracleId: string;
  oracleAddress: string;
  vote: boolean | null; // YES/NO/UNDECIDED
  confidence: number; // 0-100
  reasoning: string;
  evidence?: string;
  submittedAt: Date;
  responseTime: number;
}
```

### 3. Admin Metrics Model (`/backend/src/models/AdminMetrics.ts`)

Tracks admin performance and contributions.

**Liquidity Metrics:**
- Total liquidity provided
- Active liquidity
- Individual provision tracking
- Profit/Loss per provision

**Trading Fees:**
- Total fees generated
- Fee breakdown by market
- Monthly/yearly aggregates

**Market Metrics:**
- Markets created
- Active vs resolved markets
- Total volume generated

**Oracle Stats** (if admin is also oracle):
- Resolution accuracy
- Response times
- Fees earned as oracle

**Risk Metrics:**
- Max drawdown
- Sharpe ratio
- Win rate
- Average win/loss amounts

### 4. Updated Sealed Order Model

Now supports **multiple oracle encryption**.

**Changes:**
```typescript
// OLD (single oracle)
encryptedData: string;
metadata: { encryptedFor: string; ... };

// NEW (multi-oracle)
oracleEncryptions: [{
  oracleAddress: string;
  oracleName: string;
  encryptedData: string;
  encryptionKey: string;
  metadata: { ... };
}];
```

---

## 🔌 API Endpoints

### Oracle Management (`/api/oracles`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Get all oracles (with filters) |
| GET | `/active` | Get active oracles for a category |
| GET | `/:oracleId` | Get specific oracle |
| GET | `/:oracleId/stats` | Get oracle statistics |
| POST | `/create` | Create new oracle (admin only) |
| PUT | `/:oracleId` | Update oracle configuration |
| POST | `/:oracleId/activate` | Activate oracle |
| POST | `/:oracleId/deactivate` | Deactivate oracle |
| POST | `/:oracleId/update-metrics` | Update oracle performance metrics |

### Oracle Resolutions (`/api/oracle-resolutions`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/create` | Create resolution request |
| GET | `/pending/:oracleAddress` | Get pending resolutions for oracle |
| POST | `/:resolutionId/submit-opinion` | Submit oracle vote/opinion |
| GET | `/:resolutionId` | Get resolution details |
| GET | `/market/:marketId` | Get resolutions for market |
| GET | `/` | Get all resolutions (with filters) |
| POST | `/:resolutionId/mark-executed` | Mark as executed on-chain |
| POST | `/check-expired` | Check and resolve expired resolutions |

### Admin Metrics (`/api/admin-metrics`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/:adminAddress` | Get admin metrics |
| GET | `/:adminAddress/summary` | Get summary statistics |
| GET | `/:adminAddress/monthly-stats` | Get monthly performance |
| POST | `/:adminAddress/liquidity/add` | Record liquidity provision |
| POST | `/:adminAddress/liquidity/withdraw` | Record withdrawal |
| POST | `/:adminAddress/fees/add` | Record trading fee |
| POST | `/:adminAddress/markets/created` | Increment market count |
| POST | `/:adminAddress/markets/resolved` | Mark market resolved |

### Sealed Orders (Updated)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/create` | Create sealed order (now multi-oracle) |
| POST | `/oracle/decrypt` | Get encrypted data for specific oracle |
| POST | `/oracle/reveal` | Reveal order after matching |

---

## 🤖 Oracle Types

### 1. AI Oracles

**Purpose:** Automated resolution using AI models

**Configuration:**
```typescript
{
  type: 'ai',
  aiModel: 'GPT-4' | 'Claude' | 'Gemini',
  apiEndpoint: 'https://api.example.com/resolve',
  specializations: ['Sports', 'Politics', 'Crypto'],
  permissions: {
    canResolveMarkets: true,
    canDecryptOrders: true,
    canCreateMarkets: false,
  }
}
```

**How it works:**
1. Resolution request sent to API endpoint
2. AI analyzes market statement and evidence
3. Returns vote, confidence, and reasoning
4. Automatically submitted via API

### 2. Admin Oracles

**Purpose:** Human expert resolution

**Configuration:**
```typescript
{
  type: 'admin',
  adminUser: {
    userId: 'user_123',
    email: 'oracle@example.com',
    role: 'oracle_admin'
  },
  specializations: ['Finance', 'Technology'],
  permissions: {
    canResolveMarkets: true,
    canDecryptOrders: true,
    canCreateMarkets: true,
    canManageOracles: true,
  }
}
```

**How it works:**
1. Admin sees pending resolutions in dashboard
2. Reviews market statement, data, and evidence
3. Submits opinion with reasoning
4. Tracked for accountability

### 3. Hybrid Oracles

Combination of AI and human oversight.

---

## 🗳️ Resolution Voting System

### Workflow

```
1. Market closes → Resolution requested
   ↓
2. System creates OracleResolution
   ↓
3. Oracles receive notification
   ↓
4. Voting window opens (default: 24 hours)
   ↓
5. Oracles submit opinions:
   - Vote: YES/NO/UNDECIDED
   - Confidence: 0-100%
   - Reasoning: Text explanation
   - Evidence: Optional links/data
   ↓
6. Check consensus after each vote:
   - Need minimum votes (default: 3)
   - Need consensus % (default: 75%)
   ↓
7. Resolution:
   - Consensus reached → Market resolved
   - No consensus → Disputed
   - Deadline passed → Best effort resolution
   ↓
8. Execute on-chain
   ↓
9. Update oracle metrics (accuracy, trust score)
```

### Consensus Logic

```typescript
// Example: 5 oracles vote
YES: 4 votes (80%)
NO: 1 vote (20%)

// 80% > 75% required consensus
// Result: Market resolves to YES
```

### Time Windows

| Event | Default Time |
|-------|-------------|
| Voting window | 24 hours |
| Grace period | 2 hours |
| Dispute period | 48 hours |

Configurable per market or globally.

---

## 📊 Admin Metrics & Dashboard

### Liquidity Tracking

**What's Tracked:**
- Initial amount provided per market
- Current value (real-time)
- Profit/Loss calculations
- Withdrawal history

**Example:**
```
Market A: Provided 100 SUI → Current: 105 SUI → +5 SUI profit
Market B: Provided 50 SUI → Current: 48 SUI → -2 SUI loss
───────────────────────────────────────────────────────────
Total Liquidity: 150 SUI
Active: 153 SUI
Total P&L: +3 SUI (+2%)
```

### Fee Generation

**What's Tracked:**
- Per-market fees collected
- Transaction hashes
- Temporal aggregates (daily/monthly/yearly)

**Example:**
```
Today: 2.5 SUI in fees (15 transactions)
This Month: 45 SUI in fees
This Year: 320 SUI in fees
```

### Market Performance

**What's Tracked:**
- Total markets created
- Active vs resolved
- Average market volume
- Success rate

### Oracle Performance (if admin is oracle)

**What's Tracked:**
- Resolution accuracy
- Average response time
- Fees earned as oracle
- Trust score over time

---

## 🔐 Multi-Oracle Sealed Orders

### How It Works

**Old System (Single Oracle):**
```
Order → Encrypt for Oracle A → Store
```

**New System (Multi-Oracle):**
```
Order → Encrypt for Oracle A →
     → Encrypt for Oracle B →
     → Encrypt for Oracle C → Store all versions
```

### Benefits

1. **Redundancy** - If one oracle fails, others can still decrypt
2. **Distributed Trust** - No single point of control
3. **Consensus Matching** - Multiple oracles can verify matches
4. **Failover** - Automatic fallback if primary oracle unavailable

### Storage Structure

```typescript
{
  orderId: "order_123",
  marketId: "market_xyz",
  userAddress: "0xabc...",
  oracleEncryptions: [
    {
      oracleAddress: "0x111...",
      oracleName: "GPT-4 Oracle",
      encryptedData: "base64_encrypted_1",
      encryptionKey: "base64_key_1",
      metadata: { ... }
    },
    {
      oracleAddress: "0x222...",
      oracleName: "Admin Oracle",
      encryptedData: "base64_encrypted_2",
      encryptionKey: "base64_key_2",
      metadata: { ... }
    },
    {
      oracleAddress: "0x333...",
      oracleName: "Claude Oracle",
      encryptedData: "base64_encrypted_3",
      encryptionKey: "base64_key_3",
      metadata: { ... }
    }
  ],
  revealTime: "resolution",
  status: "active"
}
```

### Decryption Process

1. Oracle requests order data
2. Backend finds their specific encryption
3. Returns only their encrypted version
4. Oracle decrypts with SEAL
5. Can match or reveal order

---

## 🎨 Frontend Integration Guide

### Components to Build

#### 1. Oracle Management Page (`/admin/oracles`)

**Features:**
- List all oracles with filters
- Add new oracle (AI or Admin)
- Edit oracle configuration
- Activate/deactivate oracles
- View oracle statistics
- Monitor performance metrics

**UI Elements:**
```
┌─────────────────────────────────────────┐
│  Oracle Management                  [+] │
├─────────────────────────────────────────┤
│  Filters: [Type▼] [Status▼] [Sort▼]   │
├─────────────────────────────────────────┤
│  ┌────────────────────────────────┐    │
│  │ GPT-4 Oracle         ●Active   │    │
│  │ AI • Trust: 95% • Acc: 92%     │    │
│  │ [Edit] [Deactivate] [Stats]    │    │
│  └────────────────────────────────┘    │
│  ┌────────────────────────────────┐    │
│  │ Admin Oracle         ●Active   │    │
│  │ Admin • Trust: 98% • Acc: 96%  │    │
│  │ [Edit] [Deactivate] [Stats]    │    │
│  └────────────────────────────────┘    │
└─────────────────────────────────────────┘
```

#### 2. Oracle Resolution Page (`/admin/resolutions`)

**Features:**
- View pending resolution requests
- Submit oracle opinion/vote
- See voting progress
- View resolution results
- Time remaining display

**UI Elements:**
```
┌─────────────────────────────────────────┐
│  Pending Resolutions                    │
├─────────────────────────────────────────┤
│  Market: Will Bitcoin reach $100k?     │
│  Deadline: 18:30:00 remaining           │
│  Votes: 2/3 required                    │
│  ┌───────────────────────────────────┐ │
│  │ Your Vote:                         │ │
│  │  ○ YES   ○ NO   ○ UNDECIDED       │ │
│  │ Confidence: [████░░░░░░] 75%      │ │
│  │ Reasoning:                         │ │
│  │ [________________________]        │ │
│  │ Evidence (optional):               │ │
│  │ [________________________]        │ │
│  │ [Submit Opinion]                   │ │
│  └───────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

#### 3. Admin Dashboard (`/admin/dashboard`)

**Features:**
- Liquidity overview
- P&L summary
- Fee generation metrics
- Market performance
- Oracle performance (if applicable)
- Monthly charts

**UI Elements:**
```
┌─────────────────────────────────────────┐
│  Admin Dashboard                        │
├─────────────────────────────────────────┤
│  ┌──────────┐ ┌──────────┐ ┌──────────┐│
│  │Liquidity │ │   P&L    │ │  Fees   ││
│  │150.5 SUI │ │ +12.3 SUI│ │45.2 SUI ││
│  │ +5% ↑    │ │  +8.2%  │ │+15% ↑   ││
│  └──────────┘ └──────────┘ └──────────┘│
│  ┌─────────────────────────────────────┐│
│  │  Liquidity Provisions              ││
│  │  Market A: 100 SUI → 105 SUI (+5%) ││
│  │  Market B: 50 SUI → 48 SUI (-4%)   ││
│  └─────────────────────────────────────┘│
│  ┌─────────────────────────────────────┐│
│  │  Fee Generation (Monthly)          ││
│  │  [████████████░░░░░░░] 45/50 SUI   ││
│  └─────────────────────────────────────┘│
└─────────────────────────────────────────┘
```

---

## 💡 Usage Examples

### Example 1: Adding a New AI Oracle

```bash
POST /api/oracles/create
{
  "name": "GPT-4 Market Oracle",
  "type": "ai",
  "address": "0xabc123...",
  "description": "Automated oracle using GPT-4",
  "aiModel": "GPT-4",
  "apiEndpoint": "https://api.openai.com/v1/...",
  "specializations": ["Sports", "Politics"],
  "permissions": {
    "canResolveMarkets": true,
    "canDecryptOrders": true,
    "canCreateMarkets": false,
    "canManageOracles": false
  },
  "stakeAmount": 100
}
```

### Example 2: Creating Resolution Request

```bash
POST /api/oracle-resolutions/create
{
  "marketId": "market_123",
  "marketStatement": "Will Bitcoin reach $100,000 by end of 2024?",
  "requestedBy": "0xuser...",
  "votingWindow": 24,
  "requiredVotes": 3,
  "requiredConsensus": 75,
  "metadata": {
    "category": "Crypto",
    "closeTime": "2024-12-31T23:59:59Z",
    "totalVolume": 5000,
    "participantCount": 150
  }
}
```

### Example 3: Submitting Oracle Opinion

```bash
POST /api/oracle-resolutions/:resolutionId/submit-opinion
{
  "oracleAddress": "0xoracle...",
  "vote": true,
  "confidence": 85,
  "reasoning": "Based on current market trends, halvening cycle analysis, and institutional adoption rate, Bitcoin has a strong probability of reaching $100k by EOY 2024.",
  "evidence": "https://example.com/bitcoin-analysis.pdf"
}
```

### Example 4: Creating Multi-Oracle Sealed Order

```bash
POST /api/sealed-orders/create
{
  "marketId": "market_123",
  "userAddress": "0xuser...",
  "oracleEncryptions": [
    {
      "oracleAddress": "0xoracle1...",
      "oracleName": "GPT-4 Oracle",
      "encryptedData": "base64_encrypted_1",
      "encryptionKey": "base64_key_1",
      "metadata": { ... }
    },
    {
      "oracleAddress": "0xoracle2...",
      "oracleName": "Admin Oracle",
      "encryptedData": "base64_encrypted_2",
      "encryptionKey": "base64_key_2",
      "metadata": { ... }
    }
  ],
  "revealTime": "resolution",
  "expiresIn": 24
}
```

### Example 5: Tracking Admin Liquidity

```bash
# Provide liquidity
POST /api/admin-metrics/:adminAddress/liquidity/add
{
  "marketId": "market_123",
  "marketStatement": "Will Bitcoin reach $100k?",
  "amount": 100
}

# Withdraw later
POST /api/admin-metrics/:adminAddress/liquidity/withdraw
{
  "marketId": "market_123",
  "finalValue": 105
}

# Result: +5 SUI profit recorded automatically
```

---

## 🎯 Next Steps

### Frontend Development (Recommended Order)

1. **Oracle Management Page** - Allow adding/configuring oracles
2. **Admin Dashboard** - Display liquidity, P&L, fees
3. **Oracle Resolution Page** - Interface for submitting votes
4. **Update SealedOrderForm** - Support multi-oracle encryption
5. **Oracle Statistics Page** - Detailed oracle performance

### Smart Contract Integration

- Update resolution logic to accept oracle consensus
- Implement multi-sig resolution execution
- Add oracle stake management
- Create dispute resolution mechanism

### Advanced Features

- **Oracle Marketplace** - Let users choose oracles for their markets
- **Dynamic Fees** - Oracles earn based on accuracy
- **Reputation System** - Track oracle history on-chain
- **AI Oracle SDK** - Easy integration for AI providers
- **Mobile Oracle App** - Admins resolve on-the-go

---

## 📞 Support & Questions

For questions or issues with the multi-oracle system:

1. Check this documentation
2. Review API endpoint responses
3. Check backend logs for errors
4. Refer to model schemas for data structure

---

**Version:** 1.0.0
**Last Updated:** 2025-11-17
**Status:** ✅ Backend Complete, Frontend Pending
