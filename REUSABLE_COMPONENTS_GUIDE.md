# Reusable Components Guide

This document outlines the reusable UI components created to reduce code duplication and improve maintainability across the Aletheia frontend.

## Created Components

### 1. MarketStatusBadge
**Location:** `frontend/src/components/MarketStatusBadge.tsx`

Displays market status (Open/Closed/Resolved) with appropriate styling.

**Usage:**
```tsx
import { MarketStatusBadge } from "@/components/MarketStatusBadge";

<MarketStatusBadge 
  isResolved={market.isResolved} 
  isOpen={isOpen} 
/>
```

**Props:**
- `isResolved: boolean` - Whether the market is resolved
- `isOpen: boolean` - Whether the market is currently open
- `className?: string` - Additional CSS classes

---

### 2. MarketTimeDisplay
**Location:** `frontend/src/components/MarketTimeDisplay.tsx`

Displays time remaining or resolution status for markets.

**Usage:**
```tsx
import { MarketTimeDisplay } from "@/components/MarketTimeDisplay";

<MarketTimeDisplay 
  closeTime={market.closeTime} 
  isResolved={market.isResolved} 
/>
```

**Props:**
- `closeTime: number` - Market close timestamp (milliseconds)
- `isResolved: boolean` - Whether the market is resolved
- `className?: string` - Additional CSS classes

---

### 3. MarketHeader
**Location:** `frontend/src/components/MarketHeader.tsx`

Displays market header with category badges, privacy badges, status, statement, and creator info.

**Usage:**
```tsx
import { MarketHeader } from "@/components/MarketHeader";

<MarketHeader
  statement={market.statement}
  category={market.category}
  privacyMode={market.privacyMode}
  sealEnabled={market.sealEnabled}
  nautilusEnabled={market.nautilusEnabled}
  anonymizeTraders={market.anonymizeTraders}
  creator={market.creator}
  isResolved={market.isResolved}
  isOpen={isOpen}
  marketType={market.marketType}
  outcomeCount={market.outcomeCount}
  outcomes={market.outcomes}
/>
```

**Props:**
- `statement: string` - Market statement/question
- `category?: string` - Market category ID
- `privacyMode?: PrivacyMode | string` - Privacy mode
- `sealEnabled?: boolean` - Whether SEAL encryption is enabled
- `nautilusEnabled?: boolean` - Whether Nautilus is enabled
- `anonymizeTraders?: boolean` - Whether traders are anonymized
- `creator: string` - Creator address
- `isResolved: boolean` - Whether market is resolved
- `isOpen: boolean` - Whether market is open
- `marketType?: string` - Market type (e.g., "multi-outcome")
- `outcomeCount?: number` - Number of outcomes
- `outcomes?: string[]` - Array of outcome strings
- `className?: string` - Additional CSS classes

---

### 4. ProbabilityDisplay
**Location:** `frontend/src/components/ProbabilityDisplay.tsx`

Displays probability information for binary or multi-outcome markets.

**Binary Market Usage:**
```tsx
import { BinaryProbabilityDisplay } from "@/components/ProbabilityDisplay";

<BinaryProbabilityDisplay
  probabilityYes={probabilityYes}
  probabilityNo={probabilityNo}
  qYes={market.qYes}
  qNo={market.qNo}
  isResolved={market.isResolved}
  outcome={market.outcome}
/>
```

**Multi-Outcome Market Usage:**
```tsx
import { MultiOutcomeProbabilityDisplay } from "@/components/ProbabilityDisplay";

<MultiOutcomeProbabilityDisplay
  outcomes={market.outcomes}
  probabilities={probabilities}
  isResolved={market.isResolved}
  winningOutcomeIndex={market.winningOutcomeIndex}
/>
```

**Props for BinaryProbabilityDisplay:**
- `probabilityYes: number` - YES probability (0-100)
- `probabilityNo: number` - NO probability (0-100)
- `qYes: number` - YES shares quantity
- `qNo: number` - NO shares quantity
- `isResolved?: boolean` - Whether market is resolved
- `outcome?: boolean` - Winning outcome (true = YES, false = NO)
- `className?: string` - Additional CSS classes

**Props for MultiOutcomeProbabilityDisplay:**
- `outcomes: string[]` - Array of outcome strings
- `probabilities: number[]` - Array of probabilities in basis points (0-10000)
- `isResolved?: boolean` - Whether market is resolved
- `winningOutcomeIndex?: number` - Index of winning outcome
- `className?: string` - Additional CSS classes

---

### 5. ResolvedMarketDisplay
**Location:** `frontend/src/components/ResolvedMarketDisplay.tsx`

Displays resolved market information for both binary and multi-outcome markets.

**Usage:**
```tsx
import { ResolvedMarketDisplay } from "@/components/ResolvedMarketDisplay";

<ResolvedMarketDisplay
  isMultiOutcome={isMultiOutcome}
  outcome={market.outcome}
  winningOutcomeIndex={market.winningOutcomeIndex}
  outcomes={market.outcomes}
  finalProbability={probabilityYes}
/>
```

**Props:**
- `isMultiOutcome?: boolean` - Whether this is a multi-outcome market
- `outcome?: boolean` - For binary: true = YES, false = NO
- `winningOutcomeIndex?: number` - For multi-outcome: index of winning outcome
- `outcomes?: string[]` - Array of outcome strings
- `finalProbability?: number` - Final probability (0-100)
- `className?: string` - Additional CSS classes

---

### 6. TransactionButton
**Location:** `frontend/src/components/TransactionButton.tsx`

Button component with built-in loading state and spinner.

**Usage:**
```tsx
import { TransactionButton } from "@/components/TransactionButton";

<TransactionButton
  onClick={handleSubmit}
  loading={isSubmitting}
  disabled={!account}
  variant="default"
  size="lg"
>
  Submit Transaction
</TransactionButton>
```

**Props:**
- `onClick: () => void | Promise<void>` - Click handler
- `disabled?: boolean` - Whether button is disabled
- `loading?: boolean` - Whether transaction is in progress
- `children: ReactNode` - Button content
- `variant?: "default" | "secondary" | "destructive" | "outline" | "ghost" | "link"`
- `size?: "default" | "sm" | "lg" | "icon"`
- `className?: string` - Additional CSS classes
- `type?: "button" | "submit" | "reset"`

---

### 7. FormFieldGroup
**Location:** `frontend/src/components/FormFieldGroup.tsx`

Consistent form field wrapper with label, description, and error handling.

**Usage:**
```tsx
import { FormInput, FormTextarea, FormFieldGroup } from "@/components/FormFieldGroup";

// Using FormInput (includes label, error, description)
<FormInput
  label="Market Statement"
  required
  value={statement}
  onChange={(e) => setStatement(e.target.value)}
  error={errors.statement}
  description="Enter the question or statement for this market"
/>

// Using FormTextarea
<FormTextarea
  label="Evidence"
  value={evidence}
  onChange={(e) => setEvidence(e.target.value)}
  description="Provide supporting evidence"
/>

// Using FormFieldGroup for custom inputs
<FormFieldGroup
  label="Custom Field"
  required
  error={errors.custom}
  description="Custom field description"
>
  <CustomInput />
</FormFieldGroup>
```

**Props for FormInput/FormTextarea:**
- All standard HTML input/textarea props
- `label: string` - Field label
- `error?: string` - Error message to display
- `description?: string` - Help text
- `required?: boolean` - Whether field is required

---

### 8. MarketCardSkeleton
**Location:** `frontend/src/components/MarketCardSkeleton.tsx`

Loading skeleton for market cards.

**Usage:**
```tsx
import { MarketCardSkeleton } from "@/components/MarketCardSkeleton";

{isLoading ? (
  <MarketCardSkeleton />
) : (
  <MarketCard market={market} />
)}
```

---

## Utility Functions

### marketUtils.ts
**Location:** `frontend/src/lib/marketUtils.ts`

Shared utility functions for market-related operations.

**Functions:**
- `formatTimeRemaining(ms: number): string` - Format milliseconds to human-readable time
- `formatProbability(prob: number): string` - Format basis points (0-10000) to percentage string
- `formatProbabilityPercent(prob: number): string` - Format percentage (0-100) to string
- `getOutcomeColor(index: number): string` - Get color class for outcome index
- `getOutcomeBorderColor(index: number): string` - Get border/background color for trading panels

**Usage:**
```tsx
import { formatTimeRemaining, formatProbability, getOutcomeColor } from "@/lib/marketUtils";

const timeStr = formatTimeRemaining(timeRemaining);
const probStr = formatProbability(probabilityBasisPoints);
const colorClass = getOutcomeColor(outcomeIndex);
```

---

## Refactored Components

The following components have been refactored to use the new reusable components:

1. **MarketCard.tsx** - Now uses:
   - `MarketHeader`
   - `MarketTimeDisplay`
   - `BinaryProbabilityDisplay` / `MultiOutcomeProbabilityDisplay`
   - `ResolvedMarketDisplay`

2. **MultiOutcomeMarketCard.tsx** - Now uses:
   - `MarketHeader`
   - `MarketTimeDisplay`
   - `MultiOutcomeProbabilityDisplay`
   - `ResolvedMarketDisplay`

3. **YieldingMarketCard.tsx** - Now uses:
   - `MarketStatusBadge`
   - `MarketTimeDisplay`

4. **BinaryMarketCard.tsx** - Now uses:
   - `formatTimeRemaining` utility function from `marketUtils.ts`

5. **MultiOutcomeTradingPanel.tsx** - Now uses:
   - Utility functions from `marketUtils.ts` (`formatProbability`, `getOutcomeBorderColor`)

6. **ProbabilityDisplay.tsx** - Now uses:
   - Utility functions from `marketUtils.ts` (`formatProbability`, `getOutcomeColor`)

7. **UnifiedMarketForm.tsx** - Now uses:
   - `TransactionButton` for form submission with loading state

8. **EarlyResolutionForm.tsx** - Now uses:
   - `TransactionButton` for form submission with loading state

9. **LMSRCreateMarketForm.tsx** - Now uses:
   - `TransactionButton` for form submission with loading state

---

## Benefits

1. **Reduced Code Duplication** - Common patterns extracted into reusable components
2. **Consistent UI** - All market cards use the same components for consistent styling
3. **Easier Maintenance** - Changes to market display logic only need to be made in one place
4. **Better Type Safety** - Shared types and interfaces reduce errors
5. **Improved Developer Experience** - Clearer component APIs and documentation

---

## Migration Guide

To migrate existing components to use the new reusable components:

1. **Replace status badges:**
   ```tsx
   // Before
   {market.isResolved ? (
     <Badge variant="default">Resolved</Badge>
   ) : isOpen ? (
     <Badge variant="secondary">Open</Badge>
   ) : (
     <Badge variant="destructive">Closed</Badge>
   )}
   
   // After
   <MarketStatusBadge isResolved={market.isResolved} isOpen={isOpen} />
   ```

2. **Replace time displays:**
   ```tsx
   // Before
   <Clock className="h-3.5 w-3.5" />
   {market.isResolved ? "Resolved" : isOpen ? `${formatTime(timeRemaining)} left` : "Voting closed"}
   
   // After
   <MarketTimeDisplay closeTime={market.closeTime} isResolved={market.isResolved} />
   ```

3. **Replace probability displays:**
   ```tsx
   // Before - Custom probability rendering
   // After
   <BinaryProbabilityDisplay
     probabilityYes={probabilityYes}
     probabilityNo={probabilityNo}
     qYes={market.qYes}
     qNo={market.qNo}
   />
   ```

4. **Use utility functions:**
   ```tsx
   // Before
   const formatTime = (ms: number): string => { /* ... */ };
   
   // After
   import { formatTimeRemaining } from "@/lib/marketUtils";
   const timeStr = formatTimeRemaining(ms);
   ```

---

## Future Enhancements

Potential areas for further component extraction:

1. **Trading Forms** - Extract common buy/sell form patterns
2. **Share Display** - Reusable component for displaying user shares
3. **Oracle Badge** - Standardized oracle reputation display
4. **Fee Breakdown** - Reusable fee calculation and display component
5. **Media Upload** - Standardized media upload with metadata component

---

**Last Updated:** 2025-01-XX
**Status:** ✅ Implemented and Refactored

