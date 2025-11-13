# Architecture Documentation

## System Overview

Aletheia is a decentralized prediction market for truth verification built on Sui blockchain. The system combines smart contracts, a web frontend, and an AI oracle service to create and resolve prediction markets based on verifiable evidence.

## Components

### 1. Smart Contracts (Sui Move)

Located in: `contracts/sources/`

#### market.move

The core contract managing the prediction market lifecycle.

**Key Structures:**

- `Market` - Main market object (shared)
  - Statement, category, creator
  - Close time, resolve time
  - YES/NO pools (Balance<SUI>)
  - Resolution status and outcome
  - Walrus CID and Seal attestation

- `StakeTicket` - User's stake representation (owned)
  - Market ID reference
  - Side (YES/NO)
  - Amount staked
  - Timestamp

- `OracleCapability` - Authorization for oracle (owned)
  - Only holder can resolve markets

**Key Functions:**

```move
create_market(statement, category, close_time, resolve_time, walrus_cid, seal_attestation_id)
stake_on_market(market, side, stake_coin)
request_resolution(market)
resolve_market(market, outcome, oracle_cap)
claim_rewards(market, ticket)
```

**Events Emitted:**

- `MarketCreated` - New market created
- `StakePlaced` - User stakes on outcome
- `ResolutionRequested` - Resolution requested
- `MarketResolved` - Oracle resolves market
- `RewardsClaimed` - Winner claims rewards

#### registry.move

Market registry for indexing and discovery.

**Key Structures:**

- `MarketRegistry` - Global registry (shared)
  - Table of market metadata
  - Total markets counter

**Key Functions:**

```move
register_market(registry, market_id, statement, category, creator, created_at)
mark_resolved(registry, market_id)
```

### 2. Frontend (Next.js)

Located in: `frontend/src/`

#### Technology Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Wallet**: @mysten/dapp-kit
- **State**: @tanstack/react-query
- **Blockchain**: @mysten/sui

#### Key Components

**WalletButton** (`components/WalletButton.tsx`)
- Connect/disconnect Sui wallet
- Display connected address
- Uses `@mysten/dapp-kit` ConnectButton

**CreateMarketForm** (`components/CreateMarketForm.tsx`)
- Form for creating new markets
- Evidence upload (text for MVP, file in production)
- Walrus integration for evidence storage
- Calls `create_market` contract function

**MarketCard** (`components/MarketCard.tsx`)
- Display single market
- Show dynamic odds (YES/NO percentages)
- Staking interface
- Calls `stake_on_market` contract function

**MarketList** (`components/MarketList.tsx`)
- Grid of active markets
- Filters (active, resolved, category)
- Real-time updates via Sui events

#### Data Flow

1. User connects wallet
2. Frontend queries Sui blockchain for markets
3. User creates market → Evidence uploaded to Walrus → Transaction sent to blockchain
4. User stakes → Frontend creates transaction → Contract updates pools
5. Market resolves → Oracle submits resolution → Frontend shows results
6. User claims rewards → Frontend calls `claim_rewards` → Funds transferred

### 3. Oracle Service (Node.js)

Located in: `oracle/src/`

#### Technology Stack

- **Runtime**: Node.js
- **Language**: TypeScript
- **Blockchain**: @mysten/sui
- **AI**: OpenAI GPT-4
- **Storage**: Walrus client

#### Key Modules

**EventListener** (`eventListener.ts`)
- Subscribes to Sui events
- Listens for `ResolutionRequested` events
- Emits events for processing

**AIOracleService** (`aiOracle.ts`)
- Fetches claim and evidence
- Calls AI model (GPT-4) for verification
- Returns verdict with confidence score

**ResolutionService** (`resolution.ts`)
- Signs resolution transaction
- Uses Oracle Capability for authorization
- Submits outcome to blockchain

**WalrusClient** (`walrus.ts`)
- Store/retrieve data from Walrus
- Returns CIDs for on-chain storage

#### Oracle Flow

```
1. Event Listener detects ResolutionRequested
2. Fetch market details from blockchain
3. Retrieve evidence from Walrus using CID
4. Call AI service with claim + evidence
5. AI returns verdict (true/false) + confidence
6. Sign transaction with Oracle Capability
7. Submit resolution to blockchain
8. Market resolved, winners can claim
```

### 4. Data Storage (Walrus)

**What's Stored:**

- Market claim metadata
- Evidence files (text, images, documents)
- Oracle verification logs
- Resolution reasoning

**How It Works:**

1. Data uploaded to Walrus network
2. Walrus returns Content ID (CID)
3. CID stored on-chain in Market struct
4. Anyone can retrieve data using CID
5. Content-addressed, immutable storage

### 5. Attestations (Seal)

**Attestations Created For:**

- Market creation (who, when, what)
- Evidence uploads (authenticity proof)
- Oracle resolutions (signed verdicts)

**Benefits:**

- Cryptographic proof of provenance
- Tamper-evident history
- Optional encryption for sensitive data
- Time-stamped records

### 6. Automation (Nautilus)

**Use Cases:**

- Schedule oracle job after `resolve_time`
- Periodic health checks
- Automatic resolution triggers
- Multi-oracle coordination (future)

**Integration:**

- Webhook endpoints in oracle service
- Nautilus schedules and triggers jobs
- Distributed oracle network coordination

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                         Frontend (Next.js)                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Create Market│  │ Stake on     │  │ Claim        │      │
│  │              │  │ Market       │  │ Rewards      │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
                  ┌───────────────┐
                  │  Sui Wallet   │
                  │  (Sign Txs)   │
                  └───────┬───────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    Sui Blockchain                            │
│  ┌─────────────────────────────────────────────────────┐   │
│  │           Smart Contracts (Move)                     │   │
│  │  ┌──────────────┐         ┌──────────────┐         │   │
│  │  │  market.move │ ◄─────► │registry.move │         │   │
│  │  └──────────────┘         └──────────────┘         │   │
│  │         │                                           │   │
│  │         │ Emit Events                               │   │
│  │         ▼                                           │   │
│  │  ┌──────────────────────────────┐                  │   │
│  │  │ ResolutionRequested Event    │                  │   │
│  │  └──────────────────────────────┘                  │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
          ┌────────────────────────┐
          │   Oracle Service       │
          │   (Node.js)            │
          │  ┌──────────────────┐  │
          │  │ Event Listener   │  │
          │  ├──────────────────┤  │
          │  │ AI Verification  │  │
          │  ├──────────────────┤  │
          │  │ Resolution Svc   │  │
          │  └──────────────────┘  │
          └─────┬──────────┬───────┘
                │          │
        ┌───────▼──┐   ┌───▼────────┐
        │ Walrus   │   │  OpenAI    │
        │ Storage  │   │  GPT-4     │
        └──────────┘   └────────────┘
```

## Data Flow Examples

### Creating a Market

```
User → Fill Form → Upload Evidence → Walrus
                                       │
                                       ▼
                                    Get CID
                                       │
                                       ▼
User → Sign Transaction → Sui Contract (create_market)
                            │
                            ▼
                         Market Created (shared object)
                            │
                            ▼
                         Event Emitted → Frontend Updates
```

### Staking on Market

```
User → Select Market → Choose Side (YES/NO) → Enter Amount
                                                 │
                                                 ▼
                                           Sign Transaction
                                                 │
                                                 ▼
                                    Sui Contract (stake_on_market)
                                                 │
                                    ┌────────────┴────────────┐
                                    ▼                         ▼
                            Update Pool Balance      Create StakeTicket
                                    │                         │
                                    ▼                         ▼
                            Event Emitted              Transfer to User
                                    │
                                    ▼
                            Frontend Updates Odds
```

### Market Resolution

```
resolve_time Reached → Anyone Calls request_resolution
                            │
                            ▼
                    ResolutionRequested Event
                            │
                            ▼
                    Oracle Service Listens
                            │
                ┌───────────┴──────────┐
                ▼                      ▼
        Fetch Evidence          Get Market Details
        from Walrus             from Blockchain
                │                      │
                └───────────┬──────────┘
                            ▼
                    AI Analyzes Claim + Evidence
                            │
                            ▼
                    Returns Verdict (T/F) + Confidence
                            │
                            ▼
                Oracle Signs resolve_market Transaction
                            │
                            ▼
                    Sui Contract Updates Market
                            │
                ┌───────────┴──────────┐
                ▼                      ▼
        is_resolved = true      outcome = verdict
                │
                ▼
        MarketResolved Event
                │
                ▼
        Frontend Shows Result
                │
                ▼
        Winners Can Claim Rewards
```

## Security Considerations

### Smart Contracts

- Oracle Capability controls resolution authority
- Only oracle holder can resolve markets
- Immutable market parameters after creation
- StakeTicket prevents double-claiming
- Pool math prevents overflow/underflow

### Oracle Service

- Private key stored securely (env var, never committed)
- Separate oracle address (not personal wallet)
- Transaction signing isolated
- AI prompt injection prevention
- Rate limiting on resolutions

### Frontend

- Wallet connection via official libraries
- Transaction signing user-controlled
- No private key handling
- Input validation and sanitization
- HTTPS only in production

## Scalability

### Current (MVP)

- Single oracle for resolution
- Simple pool ratio for odds
- Linear gas cost with stakers
- Frontend queries on-demand

### Future Improvements

- Multi-oracle consensus
- AMM-based pricing (LMSR)
- Batch reward claims
- Indexer for fast queries
- Layer 2 aggregation

## Extension Points

### 1. Dispute System

Add dispute period before final resolution:
- Stakers can challenge verdict
- Secondary evidence submission
- Community or DAO vote on disputes

### 2. Reputation System

Track user and oracle performance:
- Accuracy scores
- Stake history
- Market creation quality

### 3. Complex Markets

Extend beyond binary outcomes:
- Multi-outcome markets
- Continuous value predictions
- Conditional markets

### 4. DAO Governance

Decentralize oracle control:
- Token-based voting
- Oracle election
- Parameter adjustments

## Testing Strategy

### Smart Contracts

```bash
cd contracts
sui move test
```

Unit tests for:
- Market creation
- Staking mechanics
- Resolution logic
- Reward calculation
- Access control

### Frontend

```bash
cd frontend
npm test
```

Component tests for:
- Wallet connection
- Form validation
- Transaction creation
- Event handling

### Integration

End-to-end tests:
- Create → Stake → Resolve → Claim flow
- Multiple concurrent markets
- Edge cases (zero stakes, ties, etc.)

### Oracle

Mock tests for:
- Event subscription
- AI service calls
- Transaction signing
- Error handling

## Monitoring & Operations

### Key Metrics

- Total markets created
- Total value locked (TVL)
- Active markets
- Resolution accuracy
- Oracle uptime
- Gas costs

### Logging

- Contract events to indexer
- Oracle service logs (structured)
- Frontend errors (Sentry)
- API usage (Walrus, Seal, Nautilus)

### Alerts

- Oracle service down
- Resolution failures
- Contract gas issues
- Frontend errors spike

## Resources

- [Sui Move Book](https://move-book.com/)
- [Sui TypeScript SDK](https://sdk.mystenlabs.com/typescript)
- [Next.js Docs](https://nextjs.org/docs)
- [Walrus Whitepaper](https://docs.walrus.site)
