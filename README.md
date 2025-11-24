<div align="center">
  <img src="frontend/public/logo-black-v2.png" alt="Aletheia Logo" width="300">
</div>

# Aletheia 🔮

**Decentralized Truth Verification via AI-Powered Prediction Markets**

A next-generation prediction market platform built on Sui that combines automated market making, AI oracles, cryptographic privacy, and media provenance verification.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Sui](https://img.shields.io/badge/Sui-Mainnet_Ready-6fbcf0.svg)
![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)

---

## 🚀 Quick Start

### Automated Setup

```bash
./setup.sh
```

### Manual Setup

1. **Install dependencies**

   ```bash
   cd frontend && npm install
   cd ../backend && npm install
   cd ../oracle && npm install
   cd ../e2e && npm install
   ```

2. **Deploy contracts**

   ```bash
   cd contracts
   sui client publish --gas-budget 100000000
   ```

3. **Configure environment**

   Copy `.env.example` files to `.env` in each directory:

   - `backend/.env.example` → `backend/.env`
   - `frontend/.env.example` → `frontend/.env.local`
   - `oracle/.env.example` → `oracle/.env`
   - `e2e/.env.example` → `e2e/.env`

   Fill in your values (see [docs/SETUP_INSTRUCTIONS.md](./docs/SETUP_INSTRUCTIONS.md) for details).

4. **Start services**

   ```bash
   # Terminal 1 - Backend
   cd backend && npm run dev

   # Terminal 2 - Frontend
   cd frontend && npm run dev

   # Terminal 3 - Oracle (optional)
   cd oracle && npm start
   ```

5. **Open the app**
   Visit `http://localhost:3000`

📖 **Detailed setup**: [docs/SETUP_INSTRUCTIONS.md](./docs/SETUP_INSTRUCTIONS.md)

---

## ✨ Key Features

### 🎯 Prediction Markets

- **Automated Market Making** - LMSR algorithm for efficient price discovery
- **Multi-Outcome Markets** - Support for 2-10 possible outcomes
- **Real-time Probabilities** - Live updates based on trading activity
- **Instant Settlements** - Automated payouts upon resolution

### 🔒 Privacy & Security

- **Sealed Markets** - Complete privacy using SEAL on-chain encryption
- **Media Provenance** - AI-powered verification of image authenticity
- **Encrypted Comments** - Premium content with AES-GCM encryption
- **Wallet Authentication** - Sui wallet required for all actions

### 🤖 AI-Powered Oracles

- **Multi-Oracle System** - AI, Admin, and Hybrid oracle types
- **Consensus Voting** - Configurable vote requirements and thresholds
- **Trust Scoring** - Real-time performance tracking and reputation
- **Nautilus Integration** - Attestation-verified resolutions with AWS Nitro Enclaves

### 📊 Analytics & Visualization

- **Interactive Charts** - Real-time probability graphs with 500+ data points
- **Market Analytics** - Liquidity, P/L, fees, and risk metrics
- **Portfolio Tracking** - Personal position and earnings dashboard
- **Leaderboard** - Top traders and oracle performance

### 💬 Social Features

- **Threaded Comments** - Organized discussions with upvoting
- **Premium Content** - Monetize insights with encrypted comments
- **User Profiles** - Track trader performance and reputation

---

## 🏗️ Architecture

```
Frontend (Next.js) → Sui Contracts → Backend (Express) → MongoDB
                    ↓
                 Walrus Storage
                    ↓
              Oracle Services
```

**Tech Stack:**

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS
- **Backend**: Express.js, MongoDB, Mongoose
- **Contracts**: Sui Move, LMSR algorithm
- **Storage**: Walrus (decentralized storage)
- **Encryption**: SEAL (identity-based), AES-GCM

---

## 📚 Documentation

| Document                                                                      | Description                    |
| ----------------------------------------------------------------------------- | ------------------------------ |
| [SETUP_INSTRUCTIONS.md](./docs/SETUP_INSTRUCTIONS.md)                         | Step-by-step setup guide       |
| [DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md)                             | Production deployment          |
| [NAUTILUS_PRODUCTION_QUICKSTART.md](./docs/NAUTILUS_PRODUCTION_QUICKSTART.md) | Nautilus oracle setup          |
| [SEALED_MARKETS_GUIDE.md](./docs/SEALED_MARKETS_GUIDE.md)                     | Sealed markets technical guide |
| [E2E_IMPLEMENTATION_GUIDE.md](./docs/E2E_IMPLEMENTATION_GUIDE.md)             | End-to-end testing             |

All documentation is in the `/docs` folder.

---

## 🧪 Testing

```bash
# Frontend tests
cd frontend && npm test

# Backend tests
cd backend && npm test

# Contract tests
cd contracts && sui move test

# E2E tests
cd e2e && npm test
```

---

## 🔗 Blockchain Object IDs

Current deployed contract object IDs on Sui:

### Core Contracts

| Object                | ID                                                                   | Description                       |
| --------------------- | -------------------------------------------------------------------- | --------------------------------- |
| **Package ID**        | `0xdd8bfda9da5fed3f5e622d253eeced651fedba300139a8a8384acf70984b2f2f` | Main Aletheia contract package    |
| **Protocol Treasury** | `0xe2026def3e61f9050d6ec8f59dda28143d940d2caf9b70a1029b38625280e2ef` | Treasury for regular LMSR markets |
| **Market Registry**   | `0x721856a4034bf872f93e7aa2bac3d66ec1b6a87f1b1331d24e6ad58d430aca10` | Registry tracking all markets     |
| **Comment Registry**  | `0x1c526c896c9990c937f8824ce62b96ab8f6429135815868f3b6994a1108d40a1` | Registry for encrypted comments   |
| **Admin Registry**    | `0x029b70df108f8fb9061f1bc0407110c865f44124af88a2b8dd5c4c9705f25802` | Registry for admin capabilities   |

### Oracle System

| Object                | ID                                                                   | Description                           |
| --------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| **Oracle Registry**   | `0x93768ee8df3a8c4324310a2d79883415ca0a6047be53133553cbe34fb5742e27` | Registry of all registered oracles    |
| **Oracle Capability** | `0xa426198bc33218ac776e3b4bd8073fd1fad298efb25a91f7cdad9d172c64b292` | Oracle capability object (per oracle) |
| **Oracle Address**    | `0x89c2be87d2a3db2ad43f13a5b989868529c43f5d43ddad6ece3089f17df5338a` | Oracle wallet address                 |
| **Nautilus Registry** | `0xb5ca6d932aeb358048aa6a3e9d8510a2cdffde5eae3cbaba59fbd46849f9ecfb` | Nautilus oracle registry              |

### SEAL Encryption

| Object                | ID                                                                   | Description                    |
| --------------------- | -------------------------------------------------------------------- | ------------------------------ |
| **SEAL Key Server 1** | `0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75` | SEAL key server for encryption |
| **SEAL Key Server 2** | `0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8` | SEAL key server for encryption |

### System Objects

| Object    | ID    | Description             |
| --------- | ----- | ----------------------- |
| **Clock** | `0x6` | Sui system clock object |

> **Note**: These object IDs are extracted from the current deployment. To view them on-chain, visit [Sui Explorer](https://suiscan.xyz) using the Package ID above.

---

## 🗺️ Roadmap

### ✅ Completed

- Multi-outcome markets (2-10 outcomes)
- Sealed markets with SEAL encryption
- Multi-oracle consensus system with reputation tracking
- Media provenance verification with metadata extraction
- Nautilus oracle integration with attestation verification
- Admin capability system
- Premium encrypted comments

### 🚧 In Progress

- Verified data marketplace frontend
- Real multi-oracle queries (Claude, Gemini)
- Advanced chart controls
- Notification system

### 📅 Coming Soon

- Liquidity mining rewards
- DAO governance for disputes
- Cross-chain bridges
- Mobile app (React Native)

---

**Aletheia** - _Truth in markets, powered by blockchain_

© 2024 Aletheia. All rights reserved.
