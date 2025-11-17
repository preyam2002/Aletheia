# Aletheia Testing Guide

This document provides comprehensive information about testing the Aletheia prediction markets platform.

## Table of Contents

- [Test Structure](#test-structure)
- [Frontend E2E Tests](#frontend-e2e-tests)
- [Backend API Tests](#backend-api-tests)
- [Smart Contract E2E Tests](#smart-contract-e2e-tests)
- [Running Tests](#running-tests)
- [Test Coverage](#test-coverage)

## Test Structure

The project includes three types of tests:

1. **Frontend E2E Tests** (`/frontend/e2e/`) - Playwright-based UI tests
2. **Backend API Tests** (`/backend/src/__tests__/`) - Jest + Supertest integration tests
3. **Smart Contract E2E Tests** (`/e2e/src/`) - TSX-based blockchain interaction tests

## Frontend E2E Tests

### Location
`/frontend/e2e/`

### Framework
Playwright with TypeScript

### Test Files

- `homepage.spec.ts` - Homepage navigation and dark mode
- `markets.spec.ts` - Market creation, trading, and discovery
- `social.spec.ts` - Social features, comments, follows, referrals
- `analytics.spec.ts` - Analytics dashboard, portfolio, leaderboard
- `admin-yield.spec.ts` - Admin dashboard and yield vault
- `responsive.spec.ts` - Mobile and tablet responsiveness
- `accessibility.spec.ts` - Accessibility compliance

### Running Frontend Tests

```bash
cd frontend

# Run all tests
npm test

# Run with UI mode (interactive)
npm run test:ui

# Run in headed mode (see browser)
npm run test:headed

# Run specific browser
npm run test:chromium
npm run test:firefox
npm run test:webkit

# View test report
npm run test:report
```

### Configuration

Tests are configured in `playwright.config.ts`:
- Runs on `http://localhost:4000`
- Tests on Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari
- Automatically starts dev server before tests
- Captures screenshots on failure
- Generates HTML reports

## Backend API Tests

### Location
`/backend/src/__tests__/`

### Framework
Jest + Supertest + TypeScript

### Test Files

- `setup.ts` - Test environment setup and MongoDB configuration
- `markets.test.ts` - Market API endpoints
- `comments.test.ts` - Comments and replies API
- `social.test.ts` - Follow, activity feed API
- `analytics.test.ts` - Analytics and trends API
- `portfolio.test.ts` - Portfolio and P/L API
- `leaderboard.test.ts` - Leaderboard and search API
- `referrals.test.ts` - Referral tracking API
- `resolutions.test.ts` - Market resolution API
- `rewards.test.ts` - Rewards and claims API
- `limitOrders.test.ts` - Limit orders, order book, matching
- `ai.test.ts` - AI suggestions, market analysis, predictions
- `users.test.ts` - User profiles, stats, activity
- `priceHistory.test.ts` - Price history, charts, snapshots

### Running Backend Tests

```bash
cd backend

# Run all tests
npm test

# Run in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

### Configuration

Tests are configured in `jest.config.js`:
- Uses `ts-jest` for TypeScript support
- Test environment: Node.js
- Includes setup file for database configuration
- Coverage reports in `coverage/` directory
- 30-second timeout for tests

### Database Setup

The tests use a test MongoDB database:
- Default: `mongodb://localhost:27017/aletheia-test`
- Override with `MONGODB_URI_TEST` environment variable
- Database is cleared before each test

## Smart Contract E2E Tests

### Location
`/e2e/src/`

### Framework
TSX + Sui SDK

### Test Files

- `market.e2e.test.ts` - Complete LMSR market lifecycle
- `multi-user.e2e.test.ts` - Multi-user market interactions
- `multi-outcome.e2e.test.ts` - Multi-outcome markets (3+ options)
- `yield-vault.e2e.test.ts` - Yield vault deposit/withdraw
- `admin.e2e.test.ts` - Admin capability management
- `oracle-reputation.e2e.test.ts` - Oracle reputation tracking and weighting
- `price-prediction.e2e.test.ts` - BTC/ETH/SUI/SOL price prediction markets
- `auto-distribution.e2e.test.ts` - Automatic payout distribution
- `auto-redeem-all.ts` - Batch redemption testing
- `auto-redeem-loop.ts` - Continuous redemption loop

### Running Smart Contract Tests

```bash
cd e2e

# Run all tests
npm run test:all

# Run specific test suites
npm run test:market          # LMSR market tests
npm run test:multi           # Multi-user tests
npm run test:multi-outcome   # Multi-outcome markets
npm run test:yield           # Yield vault tests
npm run test:admin           # Admin capabilities
npm run test:oracle-reputation  # Oracle reputation system
npm run test:price-prediction   # Price prediction markets

# Utility scripts
npm run setup               # Setup test environment
npm run recover-funds       # Recover test funds
npm run auto-redeem-all     # Redeem all positions
```

### Prerequisites

Smart contract tests require:

1. **Environment Variables** (create `.env` in `/e2e/`)
   ```env
   SUI_NETWORK=testnet
   SUI_RPC_URL=https://fullnode.testnet.sui.io:443
   PACKAGE_ID=0x...  # Your deployed package ID
   SUI_TEST_PRIVATE_KEY=0x...  # Hex format private key
   ORACLE_CAP_ID=0x...  # Optional: For resolution tests
   ADMIN_CAP_ID=0x...  # Optional: For admin tests
   ```

2. **Test Wallet with SUI**
   - Get testnet SUI: https://faucet.sui.io/
   - Minimum ~0.01 SUI for basic tests
   - More for comprehensive testing

3. **Deployed Contracts**
   - Deploy contracts to testnet first
   - Update `PACKAGE_ID` in `.env`

### What the Tests Do

1. **market.e2e.test.ts**
   - Creates LMSR market
   - Buys YES and NO shares
   - Verifies probability calculations
   - Requests resolution
   - Oracle resolves market
   - Redeems winnings
   - Tests early resolution with SEAL

2. **multi-outcome.e2e.test.ts**
   - Creates market with 3+ outcomes
   - Buys shares for different outcomes
   - Verifies multi-outcome LMSR pricing

3. **yield-vault.e2e.test.ts**
   - Deposits SUI to yield vault
   - Checks 5% APR calculation
   - Withdraws with interest

4. **admin.e2e.test.ts**
   - Tests admin capability system
   - Adds/removes admins
   - Verifies permissions

5. **oracle-reputation.e2e.test.ts**
   - Records oracle resolutions
   - Tracks oracle accuracy
   - Tests reputation-based weighting

6. **price-prediction.e2e.test.ts**
   - Creates BTC/ETH/SUI/SOL prediction markets
   - Places higher/lower predictions
   - Tests price range generation

## Test Coverage

### Frontend Coverage

| Feature | Tests |
|---------|-------|
| Navigation | ✅ All pages |
| Market Creation | ✅ All types |
| Trading | ✅ Buy/Sell |
| Social Features | ✅ Comments, Follows, Referrals |
| Analytics | ✅ Dashboard, Charts |
| Portfolio | ✅ Positions, P/L |
| Leaderboard | ✅ Rankings, Search |
| Yield Vault | ✅ Deposit/Withdraw UI |
| Admin Dashboard | ✅ Capabilities |
| Dark Mode | ✅ Theme Toggle |
| Responsive | ✅ Mobile/Tablet |
| Accessibility | ✅ A11y Compliance |
| AI Suggestions | ✅ Page rendering |
| Earnings Dashboard | ✅ UI display |
| Market Discovery | ✅ Filters & search |
| Resolutions | ✅ Interface |
| Evidence Marketplace | ✅ Page load |

### Backend Coverage

| API Group | Endpoints Tested |
|-----------|------------------|
| Markets | 6+ endpoints |
| Comments | 5+ endpoints |
| Social | 6+ endpoints |
| Analytics | 5+ endpoints |
| Portfolio | 5+ endpoints |
| Leaderboard | 3+ endpoints |
| Referrals | 4+ endpoints |
| Resolutions | 3+ endpoints |
| Rewards | 4+ endpoints |
| Limit Orders | 7+ endpoints |
| AI | 7+ endpoints |
| Users | 8+ endpoints |
| Price History | 6+ endpoints |

### Smart Contract Coverage

| Contract Module | Tests |
|-----------------|-------|
| lmsr_simple | ✅ Full lifecycle |
| multi_outcome_lmsr | ✅ Create & Trade |
| yield_vault | ✅ Deposit/Withdraw |
| admin | ✅ Capabilities |
| early_resolution | ✅ SEAL evidence |
| oracle_reputation | ✅ Reputation tracking |
| price_prediction | ✅ BTC/ETH/SUI/SOL markets |

## CI/CD Integration

Tests can be integrated into CI/CD pipelines:

```yaml
# Example GitHub Actions
- name: Frontend Tests
  run: cd frontend && npm test

- name: Backend Tests
  run: cd backend && npm test

- name: Smart Contract Tests
  run: cd e2e && npm run test:all
  env:
    SUI_NETWORK: testnet
    PACKAGE_ID: ${{ secrets.PACKAGE_ID }}
    SUI_TEST_PRIVATE_KEY: ${{ secrets.TEST_PRIVATE_KEY }}
```

## Writing New Tests

### Frontend (Playwright)

```typescript
import { test, expect } from '@playwright/test';

test.describe('My Feature', () => {
  test('should do something', async ({ page }) => {
    await page.goto('/my-page');
    await expect(page.locator('h1')).toBeVisible();
  });
});
```

### Backend (Jest + Supertest)

```typescript
import request from 'supertest';
import express from 'express';
import myRouter from '../routes/my-route';

const app = express();
app.use(express.json());
app.use('/api/my-route', myRouter);

describe('My API', () => {
  it('should return data', async () => {
    const response = await request(app)
      .get('/api/my-route')
      .expect('Content-Type', /json/);

    expect(response.status).toBe(200);
  });
});
```

### Smart Contracts (TSX + Sui SDK)

```typescript
import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";

async function testMyFeature() {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::my_module::my_function`,
    arguments: [/* args */],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
  });

  console.log('Result:', result);
}
```

## Troubleshooting

### Frontend Tests Failing

- Ensure dev server is running or configured in playwright.config.ts
- Check that port 4000 is available
- Clear browser cache: `npx playwright test --clear-cache`

### Backend Tests Failing

- Verify MongoDB is running
- Check database connection string
- Ensure test database is accessible

### Smart Contract Tests Failing

- Verify environment variables are set
- Check wallet has sufficient SUI
- Ensure package is deployed to correct network
- Confirm contract addresses are correct

## Best Practices

1. **Keep tests isolated** - Each test should be independent
2. **Use descriptive names** - Test names should explain what they test
3. **Test user flows** - Focus on end-to-end user scenarios
4. **Mock external dependencies** - When appropriate for backend tests
5. **Clean up resources** - Smart contract tests should clean up after themselves
6. **Run tests before commits** - Ensure all tests pass
7. **Update tests with features** - Keep tests in sync with code

## Resources

- [Playwright Docs](https://playwright.dev/)
- [Jest Docs](https://jestjs.io/)
- [Supertest Docs](https://github.com/visionmedia/supertest)
- [Sui SDK Docs](https://sdk.mystenlabs.com/typescript)
