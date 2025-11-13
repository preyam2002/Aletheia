# Frontend Integration Guide for LMSR Markets

## 🎨 Overview

This guide explains how to integrate and use the LMSR prediction market frontend components.

## 📦 New Components Created

### 1. Hooks

**`/src/hooks/useLMSRMarkets.ts`**
- Fetches all LMSR markets from blockchain
- Calculates real-time probabilities
- Returns markets with typed interface

**`/src/hooks/useProbabilityHistory.ts`**
- Fetches probability history from MongoDB backend
- Polls every 10 seconds for updates
- Used for graphing probability changes

**`/src/hooks/useMarketTrades.ts`**
- Fetches trade history for a market
- Polls every 5 seconds for new trades
- Shows all YES/NO purchases

### 2. Components

**`/src/components/LMSRCreateMarketForm.tsx`**
- Form to create new LMSR markets
- Configurable liquidity parameter (b)
- Shows max loss calculation
- Uploads evidence to Walrus
- Calls `lmsr_simple::create_market`

**`/src/components/LMSRMarketCard.tsx`**
- Displays individual market
- Shows current probabilities (YES/NO)
- Buy YES/NO shares interface
- Request resolution button
- Toggle to show/hide probability graph
- Redeem shares after resolution

**`/src/components/LMSRMarketList.tsx`**
- Lists all LMSR markets
- Search and filter functionality
- Active/Resolved filters
- Refresh button

**`/src/components/ProbabilityGraph.tsx`**
- Line chart showing probability over time
- Uses Recharts library
- Fetches data from MongoDB backend API
- Auto-updates every 10 seconds

### 3. Page

**`/src/app/lmsr/page.tsx`**
- Main LMSR markets page
- Shows create form + market list
- Feature cards explaining LMSR benefits

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd frontend
npm install
# This will install recharts and other deps
```

### 2. Configure Environment

```bash
# frontend/.env.local
NEXT_PUBLIC_SUI_NETWORK=testnet
NEXT_PUBLIC_PACKAGE_ID=<your-deployed-package-id>
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space
```

### 3. Run Development Server

```bash
npm run dev
```

Access at: http://localhost:4000/lmsr

## 📊 Component Usage

### Using LMSRMarketList

```tsx
import { LMSRMarketList } from '@/components/LMSRMarketList';

export default function MarketsPage() {
  return (
    <div>
      <h1>Markets</h1>
      <LMSRMarketList />
    </div>
  );
}
```

### Using Individual Market Card

```tsx
import { LMSRMarketCard } from '@/components/LMSRMarketCard';
import { useLMSRMarkets } from '@/hooks/useLMSRMarkets';

export default function MarketDetail({ id }: { id: string }) {
  const { markets } = useLMSRMarkets();
  const market = markets.find(m => m.id === id);

  if (!market) return <div>Market not found</div>;

  return <LMSRMarketCard market={market} />;
}
```

### Using Probability Graph

```tsx
import { ProbabilityGraph } from '@/components/ProbabilityGraph';

export default function MarketAnalytics({ marketId }: { marketId: string }) {
  return (
    <div>
      <h2>Probability History</h2>
      <ProbabilityGraph marketId={marketId} />
    </div>
  );
}
```

### Using Create Form

```tsx
import { LMSRCreateMarketForm } from '@/components/LMSRCreateMarketForm';

export default function CreateMarket() {
  return (
    <div>
      <h1>Create New LMSR Market</h1>
      <LMSRCreateMarketForm />
    </div>
  );
}
```

## 🎯 Market Interface

```typescript
interface LMSRMarket {
  id: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;    // 'b' parameter
  qYes: number;              // YES shares sold
  qNo: number;               // NO shares sold
  isResolved: boolean;
  outcome?: boolean;         // true = YES, false = NO
  probabilityYes: number;    // in basis points (0-10000)
}
```

## 📈 Probability Calculation

The frontend calculates probabilities using the LMSR formula:

```typescript
P(YES) = e^(q_yes/b) / (e^(q_yes/b) + e^(q_no/b))
```

Example:
```typescript
const qYes = 200;
const qNo = 150;
const b = 1000;

const expYes = Math.exp(qYes / b);  // e^0.2
const expNo = Math.exp(qNo / b);    // e^0.15
const probability = expYes / (expYes + expNo);
// probability ≈ 0.512 = 51.2%
```

## 🔄 Transaction Examples

### Create Market

```typescript
const tx = new Transaction();

const [fundingCoin] = tx.splitCoins(tx.gas, [
  tx.pure.u64(700_000_000_000) // 700 SUI
]);

tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::create_market`,
  arguments: [
    tx.pure.string("Bitcoin will reach $100k by Dec 31, 2025"),
    tx.pure.u64(closeTime),      // milliseconds
    tx.pure.u64(resolveTime),    // milliseconds
    tx.pure.string(walrusCid),   // evidence blob ID
    tx.pure.u64(1000),           // liquidity parameter (b)
    fundingCoin,
  ],
});

await signAndExecuteTransaction({ transaction: tx });
```

### Buy YES Shares

```typescript
const tx = new Transaction();

const [payment] = tx.splitCoins(tx.gas, [
  tx.pure.u64(10_000_000_000) // 10 SUI
]);

tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::buy_yes`,
  arguments: [
    tx.object(marketId),
    tx.pure.u64(10_000_000_000), // quantity (same as payment for simplicity)
    payment,
  ],
});

await signAndExecuteTransaction({ transaction: tx });
```

### Request Resolution

```typescript
const tx = new Transaction();

tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::request_resolution`,
  arguments: [tx.object(marketId)],
});

await signAndExecuteTransaction({ transaction: tx });
```

### Redeem Winning Shares

```typescript
const tx = new Transaction();

tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::redeem`,
  arguments: [tx.object(marketId)],
});

await signAndExecuteTransaction({ transaction: tx });
```

## 🎨 Styling

All components use Tailwind CSS and shadcn/ui components:

- **glassmorphic** - Custom glass morphism effect
- Dark mode compatible
- Responsive design
- Accessible components

## 📊 Backend API Integration

Components fetch historical data from MongoDB backend:

```typescript
// Probability history
GET http://localhost:3001/api/markets/:marketId/probability?limit=100

// Trade history
GET http://localhost:3001/api/markets/:marketId/trades

// Current probability
GET http://localhost:3001/api/markets/:marketId/probability/current
```

## 🔧 Customization

### Change Liquidity Parameter Default

Edit `LMSRCreateMarketForm.tsx`:

```typescript
const [formData, setFormData] = useState({
  // ...
  liquidityParam: '2000', // Change from 1000 to 2000
  initialFunding: '1400', // Adjust funding accordingly
});
```

### Change Graph Update Interval

Edit `useProbabilityHistory.ts`:

```typescript
// Change from 10 seconds to 5 seconds
const interval = setInterval(fetchHistory, 5000);
```

### Customize Colors

Edit the Line components in `ProbabilityGraph.tsx`:

```typescript
<Line
  dataKey="yes"
  stroke="#10b981"  // Change YES color
  strokeWidth={2}
/>
<Line
  dataKey="no"
  stroke="#ef4444"  // Change NO color
  strokeWidth={2}
/>
```

## 🐛 Troubleshooting

### "Markets not loading"
- Check NEXT_PUBLIC_PACKAGE_ID is correct
- Verify contracts are deployed
- Check Sui network connection

### "Probability graph not showing"
- Ensure backend API is running on port 3001
- Check NEXT_PUBLIC_API_URL in .env.local
- Verify MongoDB has data

### "Transaction fails"
- Check wallet has sufficient SUI
- Verify market hasn't closed
- Ensure amounts are within valid range

## ✅ Testing Checklist

- [ ] Create market form works
- [ ] Markets appear in list
- [ ] Can buy YES shares
- [ ] Can buy NO shares
- [ ] Probabilities update correctly
- [ ] Graph shows historical data
- [ ] Search/filter works
- [ ] Request resolution works
- [ ] Redeem shares works (after resolution)

## 📚 Related Files

**Frontend:**
- `/frontend/src/hooks/useLMSRMarkets.ts`
- `/frontend/src/hooks/useProbabilityHistory.ts`
- `/frontend/src/components/LMSRMarketCard.tsx`
- `/frontend/src/components/LMSRMarketList.tsx`
- `/frontend/src/components/ProbabilityGraph.tsx`
- `/frontend/src/app/lmsr/page.tsx`

**Backend:**
- `/backend/src/models/Market.ts`
- `/backend/src/routes/markets.ts`
- `/backend/src/services/EventIndexer.ts`

**Contracts:**
- `/contracts/sources/lmsr_simple.move`
- `/contracts/sources/math.move`

---

## 🎉 You're Ready!

The frontend is fully integrated with:
- ✅ LMSR market creation
- ✅ Real-time probability display
- ✅ Historical probability graphs
- ✅ Trade execution
- ✅ Market resolution
- ✅ Share redemption

Start the backend and oracle services, then access the frontend at:
**http://localhost:4000/lmsr**

Happy trading! 🚀
