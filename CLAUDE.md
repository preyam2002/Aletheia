# Aletheia — Prediction Markets Platform

## Overview
Decentralized prediction markets on Sui blockchain with LMSR AMM, AI oracle resolution, and optional SEAL encryption for privacy.

## Monorepo Structure
| Package | Path | Purpose |
|---------|------|---------|
| `backend` | `/backend` | Express.js API server |
| `frontend` | `/frontend` | Next.js 14 web app |
| `oracle` | `/oracle` | AI oracle service (OpenAI-powered) |
| `nautilus-oracle` | `/nautilus-oracle` | Rust enclave oracle (AWS Nitro) |
| `nautilus-oracle/proxy` | `/nautilus-oracle/proxy` | EC2 proxy for enclave |
| `contracts` | `/contracts` | Sui Move smart contracts |
| `e2e` | `/e2e` | End-to-end test suite |
| `scripts` | `/scripts` | Deployment & utility scripts |

## Commands
```bash
# Development
npm run dev:all           # All services in parallel
npm run dev:backend       # Backend on port 4001
npm run dev:frontend      # Frontend on port 4000
npm run dev:oracle        # Oracle service

# Build
npm run build:all         # Build backend + oracle + frontend

# Test
npm run test              # E2E tests
cd backend && npm test    # Backend unit tests
cd frontend && npm test   # Frontend unit tests
cd oracle && npm test     # Oracle unit tests

# Lint
cd backend && npm run lint:fix
cd oracle && npm run lint:fix

# Contracts
cd contracts && sui move build
cd contracts && sui client publish --gas-budget 100000000
```

## Tech Stack
- **Frontend**: Next.js 14, React 18, Tailwind CSS, Radix UI, Chart.js, Recharts, Framer Motion
- **Backend**: Express 4, MongoDB (Mongoose 8), Socket.IO, axios
- **Oracle**: TypeScript, OpenAI, MongoDB (Mongoose 9), WebSocket
- **Nautilus**: Rust (2021 edition), axum, reqwest, AWS Nitro Enclaves
- **Contracts**: Sui Move, LMSR algorithm, SEAL encryption
- **Web3**: @mysten/sui, @mysten/dapp-kit, @mysten/seal

## Database
- **MongoDB** via Mongoose
- Models: User, Market, Position, Trade, Oracle, Resolution, Comment, Activity, Reward, Follow, MarketStats, UserStats, PriceHistory, ProbabilitySnapshot

## Smart Contracts (Sui Move)
- `lmsr_market.move` — Core LMSR for binary/multi-outcome markets
- `sealed_lmsr.move` — SEAL-encrypted prediction markets
- `admin.move` — Admin registry
- `oracle.move` / `nautilus_oracle.move` — Oracle resolution
- `oracle_reputation.move` — Reputation tracking
- `protocol_treasury.move` — Fee management
- `early_resolution.move` — Early resolution voting
- `comment_registry.move` / `encrypted_comments.move` — Comments

## Key Conventions
- Backend port: 4001, Frontend port: 4000
- Sui testnet by default
- Walrus for decentralized storage
- Two oracle modes: "backend" (traditional) and "nautilus" (enclave)
- ESLint for linting
- Jest for testing

## Environment
- Root `.env.example` has shared vars (SUI_RPC_URL, PACKAGE_ID, MONGODB_URI)
- Each package has its own `.env.example`
