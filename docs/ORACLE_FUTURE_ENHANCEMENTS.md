# Oracle Future Enhancements

This document outlines planned features, improvements, and enhancements for the Aletheia Oracle Service.

## Table of Contents

1. [Reliability & Resilience](#reliability--resilience)
2. [Multi-Oracle Consensus](#multi-oracle-consensus)
3. [Advanced AI Features](#advanced-ai-features)
4. [Price Oracle Enhancements](#price-oracle-enhancements)
5. [Monitoring & Observability](#monitoring--observability)
6. [Security Enhancements](#security-enhancements)
7. [Performance Optimizations](#performance-optimizations)
8. [Dispute & Challenge System](#dispute--challenge-system)
9. [Governance & Decentralization](#governance--decentralization)
10. [Developer Experience](#developer-experience)

---

## Reliability & Resilience

### 1. Retry Mechanisms

**Priority: High**

- **Exponential backoff** for failed API calls (Walrus, OpenAI, price APIs)
- **Circuit breaker pattern** to prevent cascading failures
- **Max retry limits** with dead-letter queue for failed resolutions
- **Retry strategies**:
  - Transient errors: Retry with exponential backoff
  - Rate limits: Retry with longer delays
  - Permanent errors: Log and alert

**Implementation:**

```typescript
// Retry wrapper with exponential backoff
class RetryService {
  async withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelay: number = 1000
  ): Promise<T>;
}
```

### 2. Health Checks & Heartbeats

**Priority: High**

- **Health check endpoint** (`/health`) for monitoring
- **Periodic heartbeat** to blockchain (prove oracle is alive)
- **Graceful shutdown** handling (finish current resolutions before exit)
- **Startup validation** (check all dependencies before starting)

**Endpoints:**

- `GET /health` - Basic health check
- `GET /health/detailed` - Detailed status (walrus, seal, openai, sui)
- `GET /metrics` - Prometheus metrics

### 3. Event Subscription Resilience

**Priority: Medium**

- **Reconnection logic** for Sui event subscriptions
- **Event deduplication** (handle duplicate events)
- **Event replay** from last processed checkpoint
- **Checkpoint storage** (save last processed event cursor)

### 4. Database/State Persistence

**Priority: Medium**

- **SQLite/PostgreSQL** for storing:
  - Processed events (prevent duplicates)
  - Resolution history
  - Failed resolutions (for retry)
  - Oracle performance metrics
- **Migrations** for schema changes

---

## Multi-Oracle Consensus

### 1. Multiple Oracle Nodes

**Priority: Medium**

- **Oracle registry** on-chain (list of authorized oracles)
- **Consensus mechanism**:
  - Require N-of-M oracles to agree
  - Weighted voting (by oracle reputation)
  - Timeout for slow oracles
- **Oracle coordination** via on-chain messages or off-chain p2p

### 2. Oracle Reputation System

**Priority: Low**

- **Track accuracy** of each oracle's resolutions
- **Reputation scores** stored on-chain
- **Weight resolutions** by reputation
- **Slashing** for malicious oracles

### 3. Oracle Selection

**Priority: Low**

- **Random oracle selection** for each market
- **Load balancing** across oracles
- **Geographic distribution** (reduce single points of failure)

---

## Advanced AI Features

### 1. Multiple AI Models

**Priority: Medium**

- **Support multiple providers**:
  - OpenAI (GPT-4, GPT-4 Turbo)
  - Anthropic (Claude)
  - Google (Gemini)
  - Open source (Llama, Mistral)
- **Model selection** based on:
  - Market category
  - Evidence type (text, images, documents)
  - Cost/performance tradeoff

### 2. Specialized AI Models

**Priority: Low**

- **Domain-specific models**:
  - Financial markets (trained on financial data)
  - News verification (fact-checking models)
  - Image analysis (CLIP, vision models)
  - Document parsing (OCR + analysis)
- **Model routing** based on evidence type

### 3. Enhanced Prompting

**Priority: Medium**

- **Few-shot examples** in prompts
- **Chain-of-thought reasoning** for complex claims
- **Evidence scoring** (relevance, credibility)
- **Multi-step verification**:
  1. Extract key facts from evidence
  2. Verify each fact independently
  3. Synthesize final verdict

### 4. Confidence Calibration

**Priority: Medium**

- **Calibrate confidence scores** using historical accuracy
- **Uncertainty quantification** (when AI is unsure)
- **Reject low-confidence resolutions** (require human review)

### 5. Evidence Analysis

**Priority: High**

- **Multi-format support**:
  - Text documents
  - Images (screenshots, photos)
  - PDFs
  - URLs (fetch and analyze web content)
  - Video (extract frames + audio transcription)
- **Evidence validation**:
  - Check for tampering
  - Verify timestamps
  - Cross-reference with external sources

---

## Price Oracle Enhancements

### 1. More Data Sources

**Priority: Medium**

- **Additional exchanges**:
  - Coinbase Pro API
  - Kraken API
  - OKX API
  - Bybit API
- **Aggregators**:
  - CoinMarketCap API
  - CryptoCompare API
- **DEX prices** (Uniswap, PancakeSwap) for DeFi tokens

### 2. Price Aggregation

**Priority: High**

- **Weighted average** across multiple sources
- **Outlier detection** (remove anomalous prices)
- **Volume-weighted** prices (prefer high-volume sources)
- **Time-weighted** prices (smooth out volatility)

### 3. Historical Price Caching

**Priority: Medium**

- **Cache historical prices** (avoid repeated API calls)
- **Local database** for price history
- **Periodic updates** for recent prices
- **Backfill** historical data from multiple sources

### 4. Custom Price Feeds

**Priority: Low**

- **Support custom price feeds** (user-provided APIs)
- **On-chain price oracles** (Chainlink, Band Protocol)
- **TWAP (Time-Weighted Average Price)** for fair resolution

### 5. Market-Specific Price Logic

**Priority: Low**

- **Support different price types**:
  - Spot price
  - Futures price
  - Options price
  - Index price (e.g., DeFi Pulse Index)
- **Custom comparison operators**:
  - `>`, `<`, `==`, `!=`
  - Percentage change (`%`)
  - Volatility-based conditions

---

## Monitoring & Observability

### 1. Structured Logging

**Priority: High**

- **Winston/Pino** for structured logs
- **Log levels** (debug, info, warn, error)
- **Contextual logging** (market ID, event ID, timestamps)
- **Log aggregation** (Loki, ELK stack)

### 2. Metrics & Analytics

**Priority: High**

- **Prometheus metrics**:
  - Resolution count (total, by outcome)
  - Resolution latency (p50, p95, p99)
  - Error rates (by type)
  - API call latencies
  - Gas costs
- **Grafana dashboards** for visualization

### 3. Alerting

**Priority: High**

- **Alert conditions**:
  - Oracle service down
  - High error rate
  - Failed resolutions
  - API rate limits hit
  - Gas balance low
- **Alert channels**:
  - Slack/Discord webhooks
  - Email notifications
  - PagerDuty integration

### 4. Tracing

**Priority: Medium**

- **Distributed tracing** (OpenTelemetry)
- **Trace each resolution** end-to-end:
  - Event received
  - Evidence fetched
  - AI analysis
  - Resolution submitted
- **Performance profiling** (identify bottlenecks)

### 5. Audit Logs

**Priority: Medium**

- **Immutable audit log** of all resolutions
- **Store on-chain** or IPFS (for transparency)
- **Include**:
  - Oracle address
  - Timestamp
  - Market ID
  - Outcome
  - Confidence
  - Reasoning (optional)

---

## Security Enhancements

### 1. Rate Limiting

**Priority: High**

- **Rate limits** per market:
  - Prevent spam resolution requests
  - Cooldown period between requests
- **Global rate limits**:
  - Max resolutions per hour/day
  - Protect against DoS attacks

### 2. Input Validation

**Priority: High**

- **Validate all inputs**:
  - Market IDs (format, existence)
  - Evidence CIDs (format, accessibility)
  - AI responses (schema validation)
- **Sanitize** user-provided data before AI analysis

### 3. Private Key Security

**Priority: High**

- **Hardware Security Module (HSM)** for key storage
- **Key rotation** mechanism
- **Multi-sig** oracle capability (require multiple signatures)
- **Key derivation** from master seed

### 4. Access Control

**Priority: Medium**

- **API authentication** (if exposing HTTP endpoints)
- **IP whitelisting** for admin endpoints
- **Role-based access** (read-only, admin, operator)

### 5. Oracle Attestations

**Priority: Low**

- **Cryptographic attestations** for resolutions
- **Prove** oracle executed code correctly (Nautilus TEE)
- **On-chain verification** of attestations

---

## Performance Optimizations

### 1. Caching

**Priority: Medium**

- **Cache market objects** (avoid repeated blockchain queries)
- **Cache evidence** (decrypted evidence for recent markets)
- **Cache price data** (TTL-based)
- **Redis** for distributed caching

### 2. Parallel Processing

**Priority: Medium**

- **Process multiple markets** concurrently
- **Batch operations** where possible
- **Worker pool** for AI analysis (limit concurrent OpenAI calls)

### 3. Database Indexing

**Priority: Medium**

- **Index** frequently queried fields:
  - Market ID
  - Timestamp
  - Oracle address
  - Resolution status

### 4. Connection Pooling

**Priority: Low**

- **Pool Sui RPC connections**
- **Reuse HTTP connections** (keep-alive)
- **Connection limits** per service

---

## Dispute & Challenge System

### 1. Dispute Period

**Priority: Medium**

- **Time window** after resolution for challenges
- **Stakers can challenge** if they disagree
- **Require stake** to challenge (prevent spam)

### 2. Appeal Process

**Priority: Low**

- **Multi-level appeals**:
  1. Re-analysis by different oracle
  2. Community vote (DAO)
  3. Expert panel review
- **Escalation** based on dispute amount

### 3. Evidence Re-examination

**Priority: Medium**

- **Allow additional evidence** during dispute
- **Re-run AI analysis** with new evidence
- **Compare** original vs. disputed resolution

### 4. Slashing Mechanism

**Priority: Low**

- **Slash oracle stake** if resolution overturned
- **Reputation penalty** for incorrect resolutions
- **Temporary suspension** for repeated errors

---

## Governance & Decentralization

### 1. DAO Governance

**Priority: Low**

- **Token-based voting** for:
  - Oracle selection
  - Parameter changes (fees, timeouts)
  - Dispute resolution
- **Proposal system** on-chain

### 2. Oracle Staking

**Priority: Low**

- **Require stake** to become oracle
- **Slash stake** for malicious behavior
- **Reward** accurate oracles

### 3. Fee Structure

**Priority: Medium**

- **Resolution fees** (paid by market creator)
- **Fee distribution**:
  - Oracle operators
  - DAO treasury
  - Stakers (if applicable)
- **Dynamic fees** based on market complexity

### 4. Oracle Registry

**Priority: Medium**

- **On-chain registry** of authorized oracles
- **Add/remove oracles** via governance
- **Oracle metadata**:
  - Name, description
  - Performance metrics
  - Stake amount

---

## Developer Experience

### 1. Configuration Management

**Priority: Medium**

- **Environment-specific configs** (dev, testnet, mainnet)
- **Config validation** on startup
- **Hot-reload** for non-critical configs

### 2. Testing Infrastructure

**Priority: High**

- **Unit tests** for each service
- **Integration tests** (mock Sui, Walrus, OpenAI)
- **End-to-end tests** (testnet deployment)
- **Test fixtures** for common scenarios

### 3. Documentation

**Priority: Medium**

- **API documentation** (OpenAPI/Swagger)
- **Architecture diagrams** (updated)
- **Deployment guides**
- **Troubleshooting guide**

### 4. Development Tools

**Priority: Low**

- **CLI tool** for:
  - Manual resolution (testing)
  - Oracle status check
  - Market inspection
- **Local development** setup

### 5. Error Messages

**Priority: Medium**

- **Clear error messages** with actionable guidance
- **Error codes** for programmatic handling
- **Stack traces** in development mode only

---

## Additional Features

### 1. Market Categories

**Priority: Medium**

- **Category-specific logic**:
  - Financial markets → Price oracle
  - News verification → Fact-checking AI
  - Sports → Sports data APIs
  - Politics → Multiple sources + fact-checkers
- **Category routing** in oracle

### 2. Scheduled Resolutions

**Priority: Medium**

- **Cron jobs** for time-based resolutions
- **Check resolve_time** periodically
- **Auto-request resolution** when time reached

### 3. Resolution Notifications

**Priority: Low**

- **Notify stakers** when market resolves
- **Email/push notifications**
- **On-chain events** (already exists)

### 4. Oracle Dashboard

**Priority: Low**

- **Web UI** for oracle operators
- **View**:
  - Pending resolutions
  - Resolution history
  - Performance metrics
  - System status
- **Manual overrides** (emergency only)

### 5. Multi-Chain Support

**Priority: Low**

- **Support other chains** (Ethereum, Solana)
- **Cross-chain resolution** (if market spans chains)
- **Chain abstraction** layer

---

## Implementation Priority

### Phase 1: Critical (MVP+)

1. ✅ Retry mechanisms
2. ✅ Health checks
3. ✅ Structured logging
4. ✅ Basic metrics
5. ✅ Rate limiting
6. ✅ Input validation

### Phase 2: Important (Production Ready)

1. Database/state persistence
2. Event subscription resilience
3. Enhanced prompting
4. Price aggregation
5. Alerting
6. Caching

### Phase 3: Advanced Features

1. Multi-oracle consensus
2. Multiple AI models
3. Dispute system
4. Oracle reputation
5. DAO governance

### Phase 4: Nice to Have

1. Specialized AI models
2. Custom price feeds
3. Oracle dashboard
4. Multi-chain support

---

## Technical Debt

### Current Issues to Address

1. **Error handling**: Basic try-catch, needs improvement
2. **No retry logic**: Single attempt, fails permanently
3. **No state persistence**: Can't recover from crashes
4. **Hardcoded values**: Model names, API endpoints
5. **No testing**: Missing unit/integration tests
6. **No monitoring**: Can't track performance/issues
7. **Single oracle**: No redundancy or consensus
8. **Basic logging**: console.log only, not structured

---

## Resources & Dependencies

### New Dependencies Needed

- **Retry**: `p-retry`, `exponential-backoff`
- **Database**: `better-sqlite3` or `pg` (PostgreSQL)
- **Logging**: `winston` or `pino`
- **Metrics**: `prom-client`
- **Health checks**: `@godaddy/terminus`
- **Caching**: `ioredis` (if using Redis)
- **Testing**: `jest`, `supertest`
- **HTTP client**: `axios` (already have) or `undici`

### Infrastructure Needs

- **Database**: SQLite (dev) or PostgreSQL (prod)
- **Redis**: For caching (optional)
- **Monitoring**: Prometheus + Grafana
- **Logging**: Loki or ELK stack
- **Alerting**: PagerDuty, Slack webhooks

---

## Notes

- **Nautilus TEE**: Consider migrating to Nautilus for trustless oracle execution (see `NAUTILUS_INTEGRATION.md`)
- **Cost optimization**: Monitor OpenAI API costs, consider caching AI responses for similar claims
- **Scalability**: Current architecture supports single oracle, multi-oracle requires coordination layer
- **Security**: Current oracle requires trust in operator, TEE-based oracle removes trust requirement


