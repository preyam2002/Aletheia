# Aletheia 🔮

**Decentralized Truth Verification via AI-Powered Prediction Markets**

*Built for Sui Mainnet Hackathon - Using Walrus, SEAL, and Sui Move*

A next-generation prediction market platform that combines automated market making (using LMSR algorithm), AI oracles, cryptographic privacy, and media provenance verification to create trustless truth verification systems.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Sui](https://img.shields.io/badge/Sui-Mainnet_Ready-6fbcf0.svg)
![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)
![AI](https://img.shields.io/badge/AI-GPT--4_Powered-green.svg)

---

## 🏆 Hackathon Features (NEW)

### 🎯 **1. Multi-Outcome Markets**
- **2-10 possible outcomes** instead of just binary YES/NO
- **LMSR pricing** extended to N outcomes: `C(q) = b * ln(sum(e^(q_i/b)))`
- **Dynamic probabilities** calculated for each outcome
- **Admin-only creation** via AdminCap system
- Perfect for: *"Which team will win the championship?"* or *"Who will win the election?"*
- **Comprehensive tests** with 8 test cases in `multi_outcome_tests.move`

### 📈 **2. Price Prediction Markets**
- **Crypto price forecasting** for BTC, ETH, SUI, SOL
- **Timeframe options**: 1H, 12H, 24H, 1W, 1M
- **Auto-generate price ranges** based on current price (±10% spread)
- **Multi-outcome under the hood** using LMSR for pricing
- **Admin-only creation** for quality control
- Example: *"What will be BTC price in 24 hours?"* with ranges: `< $95k`, `$95k-$100k`, `> $100k`

### 🛡️ **3. Admin Capability System**
- **AdminCap** capability-based permissions
- **Super admin** role with permanent privileges
- **Add/remove admins** via admin management UI (`/admin`)
- **On-chain registry** tracking all admin addresses
- **Protection** - Super admin cannot be removed
- **Comprehensive tests** with 9 test cases in `admin_tests.move`

### 🖼️ **4. Media Provenance Verification**
- **Upload images** and automatically extract metadata (EXIF, compression, dimensions)
- **AI detection** of AI-generated content (missing EXIF, unusual patterns)
- **SEAL encryption** of metadata for oracle-only access
- **Walrus storage** for immutable media + encrypted metadata
- Create markets like: *"This image is AI-generated"*
- **Oracle analyzes** cryptographically-secured metadata to verify

### 🤖 **5. Multi-Oracle System with Consensus Voting** ⭐ **NEW**
- **Three Oracle Types**: AI-powered, Admin-controlled, and Hybrid (AI+Human)
- **Consensus-Based Resolution**: Configurable vote requirements and consensus thresholds
- **Multi-Oracle SEAL Encryption**: Orders encrypted separately for each oracle for redundancy
- **Real-Time Performance Tracking**: Trust scores, accuracy rates, response times
- **Admin Dashboard**: Comprehensive analytics for liquidity, P/L, fees, and risk metrics
- **Oracle Management UI**: Create, activate, deactivate, and monitor oracles
- **Resolution Voting**: Oracle operators vote on market outcomes with confidence ratings
- **Automated Trust Scoring**: Based on historical accuracy and resolution performance
- **See**: [ORACLE_QUICK_START.md](./ORACLE_QUICK_START.md) for complete setup guide

### 🔒 **6. Sealed Markets with SEAL On-Chain Encryption** ⭐ **NEW**
- **Complete privacy** for all trades using SEAL (Sui Encrypted Archive Layer)
- **On-chain decryption** - Trades encrypted/decrypted during smart contract execution
- **BLS12-381 threshold cryptography** - Requires 2 of 3 key servers for decryption
- **Hidden trade details** - Trader addresses, sides (YES/NO), amounts all encrypted
- **Aggregate-only visibility** - Only probability changes and total volume visible
- **Normal LMSR flow** - Immediate execution, no order matching delays
- **Privacy-preserving events** - Custom events that never reveal individual trades
- **Full implementation** including tests, UI, API, and comprehensive documentation
- **See**: [SEALED_MARKETS_GUIDE.md](./SEALED_MARKETS_GUIDE.md) for complete technical guide

### 🔐 **7. Nautilus ZK Privacy Integration** (Documented)
- **Private trading** with ZK-SNARKs (hide position sizes)
- **Anonymous evidence** submission for whistleblowers
- **Verifiable AI computation** with zkML proofs
- Comprehensive integration plan with 4-6 week roadmap
- See `NAUTILUS_ZK_PRIVACY_PLAN.md` for full technical spec

### 💎 **8. Verified Data Marketplace**
- **Browse and purchase** oracle-verified evidence from resolved markets
- **Filter** by confidence score, category, rating, downloads
- **Monetize truth** - Sell verified datasets
- **Provenance tracking** - Full audit trail
- Accessible via `/marketplace` in navigation

---

## ✨ Core Features (v2.0)

### 📊 **Interactive Graph Visualization**
- Full-page graph views with area and line chart modes
- Real-time probability tracking with 500+ historical data points
- Mobile-responsive design with smooth animations
- Opens in new tab for focused analysis

### 💬 **Advanced Commenting System**
- **Walrus-backed storage** - Decentralized comment hosting
- **Threaded discussions** - Organized reply chains
- **Community upvoting** - On-chain vote tracking
- **Premium encrypted comments** - Monetize insights with AES-GCM encryption
- **Purchase system** - Pay SUI to unlock premium content
- **Author earnings** - Earn from content sales

### 🎨 **Modern UI Overhaul**
- Glassmorphic design with gradient accents
- Improved market cards with better visual hierarchy
- Enhanced loading states and animations
- Dark theme with vibrant color palette

---

## 🚀 Quick Start (5 Minutes)

### Automated Setup
```bash
./setup.sh
```

This will install all dependencies, build contracts, and create config files.

### Manual Setup

1. **Install Dependencies**
```bash
cd frontend && npm install
cd ../backend && npm install
cd ../contracts && sui move build
```

2. **Deploy Contracts**
```bash
cd contracts
sui client publish --gas-budget 100000000
# Save Package ID and CommentRegistry ID
```

3. **Configure Environment**
```bash
# Create backend/.env
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=<your_package_id>
MONGODB_URI=mongodb://localhost:27017/aletheia

# Create frontend/.env.local
NEXT_PUBLIC_PACKAGE_ID=<your_package_id>
NEXT_PUBLIC_COMMENT_REGISTRY_ID=<comment_registry_id>
NEXT_PUBLIC_API_URL=http://localhost:4001
```

4. **Start Services**
```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd frontend && npm run dev
```

5. **Seed Oracle System** (Optional)
```bash
cd backend
npm run seed:oracles  # Creates 5 sample oracles (AI + Admin + Hybrid)
```

6. **Open App**
Visit `http://localhost:3000`

📖 **Detailed Instructions**: See [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)
🔮 **Oracle System Setup**: See [ORACLE_QUICK_START.md](./ORACLE_QUICK_START.md)

---

## 🎯 Features

### Prediction Markets
- **Automated Market Maker** - LMSR (Logarithmic Market Scoring Rule) algorithm for efficient price discovery
- **Real-time Odds** - Live probability updates based on trading activity
- **Instant Settlements** - Automated payouts upon market resolution
- **Early Resolution** - Submit encrypted evidence via SEAL for oracle review

### Graph & Analytics
- **Interactive Charts** - Zoom, pan, and analyze probability trends
- **Historical Data** - Track market evolution with 500+ data points
- **Dual Chart Modes** - Toggle between area and line visualizations
- **Statistical Summary** - View change over time, total upvotes, earnings

### Commenting & Discussion
- **Public Comments** - Free discussion for all users
- **Premium Comments** - Monetize insights with custom pricing
- **Threaded Replies** - Organized conversation flows
- **Upvote System** - Community-driven content ranking
- **Access Control** - Smart contract-enforced permissions
- **Earnings Dashboard** - Track premium content revenue

### Security
- **Wallet Authentication** - Sui wallet required for all actions
- **SEAL Encryption** - Identity-based encryption for oracle evidence
- **AES-GCM Encryption** - Secure premium comment content
- **On-chain Access Control** - Immutable permission enforcement

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                  Frontend (Next.js)                      │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────┐   │
│  │ Markets  │  │ Graph    │  │ Comments           │   │
│  │ - Cards  │  │ - Charts │  │ - Post/Reply      │   │
│  │ - Trade  │  │ - Stats  │  │ - Upvote          │   │
│  │ - Resolve│  │ - Export │  │ - Premium/Encrypt │   │
│  └──────────┘  └──────────┘  └────────────────────┘   │
└───────┬──────────────┬───────────────────────────────┘
        │              │
    ┌───▼───────┐  ┌──▼────────────┐
    │ Sui       │  │ Walrus        │
    │ Contracts │  │ Storage       │
    │           │  │               │
    │ - Markets │  │ - Evidence    │
    │ - Comments│  │ - Comments    │
    │ - Upvotes │  │ - Encrypted   │
    └───┬───────┘  └───────────────┘
        │ Events
    ┌───▼───────┐
    │ Backend   │
    │ (Express) │
    │           │
    │ - Indexer │
    │ - MongoDB │
    │ - API     │
    └───────────┘
```

---

## 📚 Documentation

| Document | Description |
|----------|-------------|
| **[DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)** | Step-by-step deployment instructions |
| **[GRAPH_COMMENTS_IMPLEMENTATION.md](./GRAPH_COMMENTS_IMPLEMENTATION.md)** | Technical implementation details |
| **[E2E_IMPLEMENTATION_GUIDE.md](./E2E_IMPLEMENTATION_GUIDE.md)** | End-to-end testing guide |
| **[NAUTILUS_ORACLE_GUIDE.md](./NAUTILUS_ORACLE_GUIDE.md)** | Oracle integration guide |

---

## 🎮 Usage Examples

### Creating a Market
1. Click "Create Market"
2. Enter your prediction statement
3. Upload evidence (JSON/text to Walrus)
4. Set close & resolution times
5. Fund with initial liquidity
6. Sign transaction

### Trading
1. Browse markets
2. Click "YES" or "NO"
3. Enter amount in SUI
4. Review probability impact
5. Approve transaction
6. Watch your position update

### Viewing Graph & Comments
1. Click "View Graph & Comments" on any market
2. Opens in new tab with:
   - Interactive probability chart
   - Statistical analysis
   - Full comment section
3. Post comments, upvote, or purchase premium content

### Posting Premium Content
1. Write your comment
2. Toggle "Premium Encrypted"
3. Set unlock price (e.g., 1 SUI)
4. Content encrypts automatically
5. Earn SUI when others purchase access

---

## 🌐 API Reference

### Markets
```
GET  /api/markets                    # List all markets
GET  /api/markets/:id                # Market details
GET  /api/markets/:id/probability    # Probability history (500 points)
GET  /api/markets/:id/probability/current  # Latest probability
```

### Comments
```
GET  /api/comments/:marketId         # All comments for market
GET  /api/comments/:marketId/top     # Top comments by upvotes
GET  /api/comments/author/:address   # Comments by author
GET  /api/comments/:marketId/stats   # Statistics (count, earnings, upvotes)
GET  /api/comments/access/:id/:user  # Check access rights
```

### Users
```
GET  /api/users/:address             # User profile and activity
```

---

## 🧪 Testing

### Frontend Tests
```bash
cd frontend
npm test
```

### Backend Tests
```bash
cd backend
npm test
```

### Contract Tests
```bash
cd contracts
sui move test
```

### E2E Testing
See [E2E_IMPLEMENTATION_GUIDE.md](./E2E_IMPLEMENTATION_GUIDE.md)

---

## 🔧 Tech Stack

### Frontend
- **Next.js 14** - React framework with App Router
- **TypeScript** - Type-safe development
- **Tailwind CSS** - Utility-first styling
- **Recharts** - Data visualization
- **Radix UI** - Accessible components
- **@mysten/dapp-kit** - Sui wallet integration

### Backend
- **Express.js** - REST API server
- **MongoDB** - Document database
- **Mongoose** - ODM for MongoDB
- **@mysten/sui** - Sui SDK for event indexing

### Smart Contracts
- **Sui Move** - Smart contract language
- **LMSR** - Market making algorithm
- **Walrus** - Decentralized storage
- **SEAL** - Identity-based encryption

---

## 📊 Performance

- **Event Indexing**: <5 seconds from chain to DB
- **Graph Updates**: Real-time (10s polling)
- **API Response**: <100ms average
- **Frontend Load**: <2s initial
- **Transaction Finality**: 2-3 seconds on Sui

---

## 🔐 Security

### Smart Contract Security
- No reentrancy vulnerabilities
- Access control on all sensitive functions
- Integer overflow protection
- Tested with Sui Move formal verification

### Frontend Security
- No private keys stored in browser
- All transactions require wallet approval
- Content sanitization for XSS prevention
- CORS configured for API endpoints

### Data Security
- Encrypted comments use AES-256-GCM
- Keys managed on-chain via smart contracts
- SEAL encryption for oracle-only access
- MongoDB queries use parameterized inputs

---

## 🗺️ Roadmap

### ✅ Completed (Hackathon Features)
- [x] **Media provenance verification** with SEAL encryption
- [x] **Multi-AI oracle reputation system** with on-chain tracking
- [x] **Nautilus ZK privacy** integration plan
- [x] **Verified data marketplace** for oracle-verified evidence
- [x] **Multi-oracle consensus** with weighted voting
- [x] Market creation and trading with automated market making
- [x] Interactive graph visualization
- [x] Commenting system with upvotes
- [x] Premium encrypted comments
- [x] Event indexing and real-time updates
- [x] Walrus storage integration
- [x] SEAL encryption support
- [x] Mobile-responsive UI

### 🚧 In Progress
- [ ] Deploy oracle_reputation.move to mainnet
- [ ] Enable real multi-oracle queries (Claude, Gemini)
- [ ] Market categories and filtering
- [ ] User profiles and reputation
- [ ] Advanced chart controls (export, annotations)
- [ ] Notification system

### 📅 Q1 2025
- [ ] Multi-outcome markets (>2 options)
- [ ] Liquidity mining rewards
- [ ] AMM pool creation
- [ ] Mobile app (React Native)

### 📅 Q2 2025
- [ ] DAO governance for disputes
- [ ] Cross-chain bridges
- [ ] Advanced analytics dashboard
- [ ] GraphQL API

### 📅 Future
- [ ] Conditional markets
- [ ] Derivatives and options
- [ ] Institutional features
- [ ] Compliance tools

---

## 📚 Documentation

### **Hackathon Submission**
- **[HACKATHON_SUBMISSION.md](./HACKATHON_SUBMISSION.md)** - Complete hackathon submission document
- **[INTEGRATION_SUMMARY.md](./INTEGRATION_SUMMARY.md)** - Technical integration details for all features
- **[NAUTILUS_ZK_PRIVACY_PLAN.md](./NAUTILUS_ZK_PRIVACY_PLAN.md)** - ZK privacy implementation roadmap

### **Setup & Deployment**
- **[SETUP_INSTRUCTIONS.md](./SETUP_INSTRUCTIONS.md)** - Step-by-step setup guide
- **[AUDIT_REPORT.md](./AUDIT_REPORT.md)** - Codebase audit findings and fixes

### **Technical Specs**
- Smart Contracts: `contracts/sources/` (7 Move modules, 1,992 lines)
- Oracle Service: `oracle/src/` (AI + crypto integration)
- Frontend: `frontend/src/` (Next.js 14 + TypeScript)

---

## 🤝 Contributing

We welcome contributions!

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

See [CONTRIBUTING.md](./CONTRIBUTING.md) for detailed guidelines.

---

## 📝 License

This project is licensed under the MIT License - see [LICENSE](LICENSE) for details.

---

## 🙏 Acknowledgments

- **Sui Foundation** - Blockchain infrastructure
- **Mysten Labs** - Walrus & SEAL technologies
- **Recharts** - Chart components
- **Radix UI** - Accessible primitives
- **Vercel** - Hosting and deployment

---

## 📞 Support

- **GitHub Issues**: [Report bugs](https://github.com/yourusername/aletheia/issues)
- **Documentation**: See `/docs` folder
- **Email**: support@aletheia.market

---

## 🌟 Show Your Support

If you find Aletheia useful, please consider:
- ⭐ Star this repository
- 🐦 Follow us on Twitter
- 💬 Join our Discord community
- 📢 Share with your network

---

**Aletheia** - *Truth in markets, powered by blockchain*

© 2024 Aletheia. All rights reserved.
