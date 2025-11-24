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

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

---

## 📝 License

MIT License - see [LICENSE](LICENSE) for details.

---

## 🙏 Acknowledgments

- **Sui Foundation** - Blockchain infrastructure
- **Mysten Labs** - Walrus & SEAL technologies
- **OpenAI** - AI oracle capabilities

---

## 📞 Support

- **GitHub Issues**: [Report bugs](https://github.com/yourusername/aletheia/issues)
- **Documentation**: See `/docs` folder
- **Email**: support@aletheia.market

---

**Aletheia** - _Truth in markets, powered by blockchain_

© 2024 Aletheia. All rights reserved.
