# Aletheia UX Architecture Diagram

## Component Hierarchy

```
App Layout
├── LayoutWrapper
│   ├── Sidebar (Desktop: fixed left, Mobile: slide-out drawer)
│   │   ├── Logo Header
│   │   ├── Navigation Links
│   │   │   ├── Markets (/)
│   │   │   ├── LMSR Markets (/lmsr)
│   │   │   ├── My Earnings (/earnings)
│   │   │   ├── Portfolio (/portfolio)
│   │   │   └── Buy SUI (/buy-sui)
│   │   └── Footer Info
│   │
│   ├── Page Content (varies by route)
│   │
│   └── BottomNav (Mobile only: fixed bottom)
│       ├── Markets
│       ├── LMSR
│       ├── Earnings
│       └── Portfolio
```

## Page-Level Components

### 1. `/` (Home/Markets Page)
```
page.tsx
├── WalletButton
├── Logo + Description
├── Feature Cards (3)
├── CreateMarketForm (conditional)
└── LMSRMarketList
    ├── Search Input
    ├── Filter Tabs (All/Active/Resolved)
    └── Market Grid
        └── LMSRMarketCard[] (multiple)
```

### 2. `/lmsr` (LMSR Markets + Discovery)
```
page.tsx
├── WalletButton
├── Feature Cards (3)
├── Create Market Button
├── LMSRCreateMarketForm (conditional)
└── MarketDiscovery ⭐ NEW
    ├── Quick Stats Cards (3)
    │   ├── Active Markets
    │   ├── Ending Soon
    │   └── New Markets
    │
    └── Tabs
        ├── Trending Tab
        │   └── LMSRMarketCard[] (grid)
        ├── Ending Soon Tab
        │   └── LMSRMarketCard[] (grid)
        └── New Tab
            └── LMSRMarketCard[] (grid)
```

### 3. `/portfolio` (Portfolio Dashboard) ⭐ NEW
```
page.tsx
├── WalletButton
├── Summary Cards (4)
│   ├── Total Value
│   ├── Active Positions
│   ├── Resolved
│   └── Total Markets
│
├── Active Positions Section
│   └── Position Card[]
│       ├── Market Statement (link)
│       ├── YES/NO Badges
│       ├── Current Probability
│       └── View Market Button
│
└── Resolved Positions Section
    └── Position Card[]
        ├── Market Statement (link)
        ├── Resolved Badge (YES/NO)
        └── Final Result
```

### 4. `/earnings` (Earnings Dashboard)
```
page.tsx
├── WalletButton
├── Summary Cards (3)
│   ├── Total Invested
│   ├── Total Earnings
│   └── Net Profit/Loss
│
├── Earnings Chart (Recharts)
│   └── LineChart (cumulative P/L)
│
└── Market History Table
    └── Row[] (per market)
        ├── Statement
        ├── Cost
        ├── Earnings
        ├── Net
        └── Cumulative
```

### 5. `/buy-sui` (Buy SUI Guide) ⭐ NEW
```
page.tsx
├── WalletButton
├── Quick Steps Cards (3)
│   ├── Step 1: Create Account
│   ├── Step 2: Buy SUI with Fiat
│   └── Step 3: Connect Wallet
│
├── Recommended Exchanges (4)
│   ├── Coinbase Card
│   ├── Kraken Card
│   ├── Binance Card
│   └── OKX Card
│
├── Important Notes Card
└── CTA Button → /lmsr
```

### 6. `/graph/[marketId]` (Market Graph Page)
```
page.tsx (Full page, no sidebar/bottom nav)
├── Header (sticky)
│   ├── Back Button
│   └── Title
│
├── Market Info Card
│   ├── Statement
│   ├── YES Probability
│   ├── NO Probability
│   └── Data Points Count
│
├── Chart Controls (Area/Line toggle)
├── Probability Chart (Recharts)
│   └── AreaChart or LineChart
│
└── Comments Section
    └── CommentSection Component
```

## Market Card Component

### LMSRMarketCard (Enhanced)
```
LMSRMarketCard
├── Header
│   ├── Badges
│   │   ├── "LMSR Market"
│   │   ├── Liquidity Badge ⭐ NEW (color-coded)
│   │   └── "b={param}"
│   ├── Statement
│   └── Creator Info + Total Shares ⭐ NEW
│
├── Resolved State (if isResolved)
│   ├── Outcome Display (YES/NO)
│   ├── Winning Shares (if user has any)
│   └── Redeem Button
│
└── Active State (if not resolved)
    ├── Action Buttons
    │   ├── Share Button ⭐ NEW
    │   └── View Graph Button
    │
    ├── Probability Cards (YES/NO)
    │   ├── Percentage
    │   ├── Share Count
    │   └── Progress Bar
    │
    ├── Early Resolution Form (collapsible)
    │
    ├── Trading Interface
    │   ├── YES/NO Toggle Buttons (min-h-12) ⭐ UPDATED
    │   ├── Amount Input (min-h-12) ⭐ UPDATED
    │   └── Buy Button
    │
    └── Status Info
        ├── Time Remaining
        └── Request Resolution Button (if applicable)
```

## Mobile Navigation Flow

```
Mobile Device (< 1024px)
│
├── Hamburger Menu (top-left)
│   │
│   └── [Tap] → Sidebar Slides In
│       ├── Backdrop Overlay (tap to close)
│       ├── Navigation Links
│       └── [Route Change] → Auto Close
│
└── Bottom Nav (fixed bottom)
    ├── Markets → /
    ├── LMSR → /lmsr
    ├── Earnings → /earnings
    └── Portfolio → /portfolio
```

## Desktop Navigation Flow

```
Desktop (≥ 1024px)
│
└── Sidebar (always visible)
    ├── Logo Header
    ├── Navigation Links (5)
    │   ├── Markets → /
    │   ├── LMSR Markets → /lmsr
    │   ├── My Earnings → /earnings
    │   ├── Portfolio → /portfolio
    │   └── Buy SUI → /buy-sui
    └── Footer Info
```

## Data Flow Architecture

```
User Interaction
       ↓
React Component
       ↓
Custom Hook (useLMSRMarkets)
       ↓
Backend API (Express)
       ↓
MongoDB (Market Data)
       ↓
Blockchain Events (Sui)
       ↓
Smart Contracts (Move)
```

### Market Data Flow (Detailed)

```
1. Component Mount
   └→ useLMSRMarkets() hook called

2. Hook Execution
   ├→ Fetch /api/markets (all markets)
   └→ For each market:
      └→ Fetch /api/markets/{id}/probability/current

3. Data Enrichment
   ├→ Combine market + probability data
   ├→ Sort by createdAt (newest first)
   └→ Return LMSRMarket[] array

4. Component Rendering
   ├→ MarketDiscovery filters by:
   │  ├→ Trending: active markets
   │  ├→ Ending Soon: closeTime < 24h
   │  └→ New: createdAt < 7 days
   │
   └→ LMSRMarketCard displays:
      ├→ Liquidity badge (based on qYes + qNo)
      ├→ Current probabilities
      ├→ Trading interface
      └→ Share functionality
```

## State Management

```
Global State (React Context)
├── Wallet Connection (@mysten/dapp-kit)
│   ├── useCurrentAccount()
│   └── useSignAndExecuteTransaction()
│
└── Toast Notifications (custom hook)
    └── useToast()

Component State (useState)
├── Markets (useLMSRMarkets hook)
├── UI State (modals, forms)
├── Loading States
└── Error States

URL State (Next.js Router)
├── Current Route
└── Market ID (dynamic route)
```

## Responsive Breakpoints

```
Mobile:  < 768px
  - Hamburger menu
  - Bottom nav
  - Single column
  - Full width content

Tablet:  768px - 1023px
  - Hamburger menu
  - Bottom nav
  - 2-column grids
  - Full width content

Desktop: ≥ 1024px
  - Fixed sidebar
  - No bottom nav
  - 3-column grids
  - Left margin for sidebar (256px)
```

## CSS Architecture (Tailwind)

```
Layout Classes
├── lg:ml-64          → Sidebar margin (desktop only)
├── pb-20 lg:pb-8     → Bottom nav padding (mobile)
├── lg:hidden         → Hide on desktop
└── lg:translate-x-0  → Show sidebar on desktop

Touch Targets
├── min-h-12          → 48px minimum (mobile buttons)
├── h-16              → 64px (bottom nav)
└── p-4 md:p-8        → Responsive padding

Typography
├── text-4xl md:text-5xl  → Responsive headings
├── text-lg md:text-xl    → Responsive descriptions
└── text-base             → Mobile input text

Grids
├── grid-cols-1                  → Mobile (single)
├── md:grid-cols-2               → Tablet (2 cols)
└── lg:grid-cols-3               → Desktop (3 cols)
```

## API Endpoints Used

```
Backend API (port 4001)
├── GET /api/markets
│   └→ Returns: BackendMarket[]
│
├── GET /api/markets/:id
│   └→ Returns: Market details
│
├── GET /api/markets/:id/probability/current
│   └→ Returns: { probabilityYes, qYes, qNo }
│
├── GET /api/markets/:id/probability
│   └→ Returns: ProbabilitySnapshot[] (history)
│
├── GET /api/markets/:id/trades
│   └→ Returns: Trade[] (trade history)
│
├── GET /api/users/:address/earnings
│   └→ Returns: EarningsData (P/L summary)
│
└── GET /api/comments/:marketId
    └→ Returns: Comment[] (market comments)
```

## Key Features Matrix

| Feature | Desktop | Mobile | Component |
|---------|---------|--------|-----------|
| Sidebar Nav | ✅ Fixed | ✅ Drawer | Sidebar.tsx |
| Bottom Nav | ❌ Hidden | ✅ Fixed | BottomNav.tsx |
| Market Discovery | ✅ 3 cols | ✅ 1 col | MarketDiscovery.tsx |
| Portfolio | ✅ Full | ✅ Full | portfolio/page.tsx |
| Liquidity Badge | ✅ Yes | ✅ Yes | LMSRMarketCard.tsx |
| Share Button | ✅ Clipboard | ✅ Native | LMSRMarketCard.tsx |
| Touch Targets | ⚪ N/A | ✅ 48px+ | All buttons |
| Buy SUI Guide | ✅ Full | ✅ Full | buy-sui/page.tsx |

---

## Component Dependencies

```
Pages
├── / (Home)
│   └── depends on: LMSRMarketList
│
├── /lmsr (Markets)
│   └── depends on: MarketDiscovery
│       └── depends on: LMSRMarketCard, useLMSRMarkets
│
├── /portfolio (Portfolio)
│   └── depends on: useLMSRMarkets, useCurrentAccount
│
├── /earnings (Earnings)
│   └── depends on: useCurrentAccount, Recharts
│
└── /buy-sui (Guide)
    └── depends on: none (static)

Shared Components
├── Sidebar
│   └── depends on: usePathname, Button
│
├── BottomNav
│   └── depends on: usePathname, Link
│
├── LMSRMarketCard
│   └── depends on: useSuiClient, useToast, Badge, Progress
│
└── WalletButton
    └── depends on: @mysten/dapp-kit
```

This architecture provides a scalable, maintainable, and user-friendly structure for Aletheia's prediction market platform.
