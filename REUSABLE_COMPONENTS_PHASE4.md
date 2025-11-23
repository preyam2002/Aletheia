# Reusable Components Phase 4 - Interactive Components

## Overview

This document summarizes the fourth phase of reusable component implementation, focusing on interactive components, buttons with icons, dialogs, search inputs, filter tabs, and layout components.

## New Components Created

### 1. IconButton Component

**Location:** `frontend/src/components/IconButton.tsx`

Button component with icon support and loading state.

**Usage:**

```tsx
import { IconButton } from "@/components/IconButton";

<IconButton
  icon={Clock}
  label="Request Early Resolution"
  onClick={handleClick}
  loading={isLoading}
  variant="outline"
  size="sm"
/>;
```

**Props:**

- `icon: LucideIcon` - Icon component
- `label: string` - Button label
- `onClick: () => void | Promise<void>` - Click handler
- `disabled?: boolean` - Whether button is disabled
- `loading?: boolean` - Whether action is in progress
- `variant?: ButtonVariant` - Button variant
- `size?: ButtonSize` - Button size
- `iconPosition?: "left" | "right"` - Icon position
- `className?: string` - Additional CSS classes
- `type?: "button" | "submit" | "reset"` - Button type

---

### 2. ConfirmationDialog Component

**Location:** `frontend/src/components/ConfirmationDialog.tsx`

Reusable confirmation dialog with customizable title, description, and actions.

**Usage:**

```tsx
import { ConfirmationDialog } from "@/components/ConfirmationDialog";

<ConfirmationDialog
  open={isOpen}
  onOpenChange={setIsOpen}
  onConfirm={handleConfirm}
  title="Delete Market"
  description="Are you sure you want to delete this market? This action cannot be undone."
  variant="destructive"
  loading={isDeleting}
/>;
```

**Props:**

- `open: boolean` - Whether dialog is open
- `onOpenChange: (open: boolean) => void` - Open state handler
- `onConfirm: () => void | Promise<void>` - Confirm handler
- `title: string` - Dialog title
- `description: string` - Dialog description
- `confirmLabel?: string` - Confirm button label (default: "Confirm")
- `cancelLabel?: string` - Cancel button label (default: "Cancel")
- `variant?: "default" | "destructive"` - Dialog variant
- `loading?: boolean` - Whether action is in progress

---

### 3. SearchInput Component

**Location:** `frontend/src/components/SearchInput.tsx`

Search input with icon and optional clear button.

**Usage:**

```tsx
import { SearchInput } from "@/components/SearchInput";

<SearchInput
  placeholder="Search markets..."
  value={searchQuery}
  onChange={(e) => setSearchQuery(e.target.value)}
  showClearButton
  onClear={() => setSearchQuery("")}
  onSearch={(value) => handleSearch(value)}
  debounceMs={300}
/>;
```

**Props:**

- All standard Input props
- `onSearch?: (value: string) => void` - Debounced search handler
- `debounceMs?: number` - Debounce delay in milliseconds (default: 300)
- `showClearButton?: boolean` - Whether to show clear button
- `onClear?: () => void` - Clear handler

---

### 4. FilterTabs Component

**Location:** `frontend/src/components/FilterTabs.tsx`

Standardized filter tabs with counts and icons.

**Usage:**

```tsx
import { FilterTabs } from "@/components/FilterTabs";

<FilterTabs
  value={filter}
  onValueChange={setFilter}
  options={[
    {
      value: "all",
      label: "ALL",
      shortLabel: "ALL",
      count: markets.length,
    },
    {
      value: "active",
      label: "ACTIVE",
      shortLabel: "ACT",
      count: activeMarkets.length,
      icon: TrendingUp,
    },
  ]}
/>;
```

**Props:**

- `value: string` - Selected filter value
- `onValueChange: (value: string) => void` - Change handler
- `options: FilterOption[]` - Filter options
- `className?: string` - Additional CSS classes

**FilterOption:**

- `value: string` - Option value
- `label: string` - Full label (for desktop)
- `shortLabel?: string` - Short label (for mobile)
- `count?: number` - Count to display
- `icon?: LucideIcon` - Optional icon

---

### 5. AnimatedCard Component

**Location:** `frontend/src/components/AnimatedCard.tsx`

Card component with framer-motion animations and optional link.

**Usage:**

```tsx
import { AnimatedCard } from "@/components/AnimatedCard";

<AnimatedCard href="/graph/123" hoverScale={1.02} hoverY={-4}>
  <CardHeader>...</CardHeader>
  <CardContent>...</CardContent>
</AnimatedCard>;
```

**Props:**

- `children: ReactNode` - Card content
- `href?: string` - Optional link URL
- `onClick?: () => void` - Optional click handler
- `className?: string` - Additional CSS classes
- `hoverScale?: number` - Hover scale (default: 1.02)
- `hoverY?: number` - Hover Y offset (default: -4)
- `initialY?: number` - Initial Y position (default: 20)
- `duration?: number` - Animation duration (default: 0.4)

---

### 6. CardGrid Component

**Location:** `frontend/src/components/CardGrid.tsx`

Responsive grid layout for cards.

**Usage:**

```tsx
import { CardGrid } from "@/components/CardGrid";

<CardGrid columns={{ default: 1, sm: 2, lg: 3 }} gap={6}>
  {markets.map((market) => (
    <MarketCard key={market.id} market={market} />
  ))}
</CardGrid>;
```

**Props:**

- `children: ReactNode` - Grid items
- `columns?: { default?: number; sm?: number; md?: number; lg?: number; xl?: number }` - Column configuration
- `gap?: number` - Gap between items (default: 6)
- `className?: string` - Additional CSS classes

---

## Components Refactored

### Phase 4.1: Interactive Components

1. **MarketList.tsx** ✅

   - Replaced search input with `SearchInput`
   - Replaced filter tabs with `FilterTabs`
   - Replaced grid with `CardGrid`
   - **Result:** Cleaner code, consistent UI patterns

2. **MarketCard.tsx** ✅

   - Replaced motion.div + Link + Card with `AnimatedCard`
   - **Result:** Reduced from 118 lines to ~90 lines (~24% reduction)

3. **FollowButton.tsx** ✅

   - Replaced custom button with `IconButton`
   - **Result:** Consistent button behavior

4. **EarlyResolutionButton.tsx** ✅
   - Replaced custom button with `IconButton`
   - **Result:** Consistent button behavior

### Phase 4.2: Discovery Components

5. **MarketDiscovery.tsx** ✅
   - Replaced search input with `SearchInput`
   - Replaced stat cards with `StatCard`
   - Replaced grid layouts with `CardGrid`
   - Replaced empty states with `EmptyState`
   - Replaced clear button with `IconButton`
   - **Result:** Significant code reduction, consistent UI

---

## Code Reduction Metrics

### Estimated Lines Saved (Phase 4)

| Category          | Lines Saved    |
| ----------------- | -------------- |
| Search Inputs     | ~30 lines      |
| Filter Tabs       | ~40 lines      |
| Grid Layouts      | ~25 lines      |
| Stat Cards        | ~50 lines      |
| Animated Cards    | ~30 lines      |
| Icon Buttons      | ~20 lines      |
| **Total Phase 4** | **~195 lines** |

### Combined Total (All Phases)

| Category                    | Lines Saved      |
| --------------------------- | ---------------- |
| Phase 1 (Market Components) | ~595 lines       |
| Phase 2 (UI Patterns)       | ~165 lines       |
| Phase 3 (Form & Display)    | ~90 lines        |
| Phase 4 (Interactive)       | ~195 lines       |
| **Total**                   | **~1,045 lines** |

---

## Benefits Achieved

### 1. Interactive Consistency

- ✅ All search inputs use the same component
- ✅ All filter tabs use the same component
- ✅ All icon buttons use the same component
- ✅ All grid layouts use the same component
- ✅ All animated cards use the same component

### 2. Code Quality

- ✅ Reduced code duplication by ~1,045 lines
- ✅ Improved consistency across components
- ✅ Better type safety
- ✅ Easier to maintain and update

### 3. Developer Experience

- ✅ Faster development with pre-built components
- ✅ Clearer component APIs
- ✅ Less code to write and maintain

---

## Usage Examples

### Before (MarketList.tsx)

```tsx
<div className="mb-6 space-y-4">
  <div>
    <Input
      type="text"
      value={searchQuery}
      onChange={(e) => setSearchQuery(e.target.value)}
      placeholder="SEARCH MARKETS..."
      className="w-full"
    />
  </div>

  <Tabs value={filter} onValueChange={(value) => setFilter(value as FilterType)}>
    <TabsList className="grid w-full grid-cols-3 gap-1">
      <TabsTrigger value="all" className="text-xs sm:text-sm">
        <span className="hidden sm:inline">ALL ({markets.length})</span>
        <span className="sm:hidden">ALL ({markets.length})</span>
      </TabsTrigger>
      {/* ... more tabs ... */}
    </TabsList>
  </Tabs>
</div>

<div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr">
  {filteredMarkets.map((market) => (
    <MarketCard key={market.id} market={market} />
  ))}
</div>
```

### After (MarketList.tsx)

```tsx
<div className="mb-6 space-y-4">
  <SearchInput
    type="text"
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    placeholder="SEARCH MARKETS..."
    className="w-full"
  />

  <FilterTabs
    value={filter}
    onValueChange={(value) => setFilter(value as FilterType)}
    options={[
      { value: "all", label: "ALL", shortLabel: "ALL", count: markets.length },
      { value: "active", label: "ACTIVE", shortLabel: "ACT", count: activeCount },
      { value: "resolved", label: "RESOLVED", shortLabel: "RES", count: resolvedCount },
    ]}
  />
</div>

<CardGrid columns={{ default: 1, sm: 2, lg: 3 }} gap={6}>
  {filteredMarkets.map((market) => (
    <MarketCard key={market.id} market={market} />
  ))}
</CardGrid>
```

### Before (MarketCard.tsx)

```tsx
<Link href={`/graph/${market.id}`} className="h-full">
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    whileHover={{ scale: 1.02, y: -4 }}
    className="cursor-pointer h-full"
  >
    <Card className="glassmorphic hover:border-primary/30 transition-all duration-300 overflow-visible relative group h-full flex flex-col !bg-background/60">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
      {/* ... card content ... */}
    </Card>
  </motion.div>
</Link>
```

### After (MarketCard.tsx)

```tsx
<AnimatedCard href={`/graph/${market.id}`}>
  <CardHeader>...</CardHeader>
  <CardContent>...</CardContent>
</AnimatedCard>
```

---

## Component Inventory

### Total Reusable Components Created (All Phases)

| Phase   | Component                      | Purpose                     |
| ------- | ------------------------------ | --------------------------- |
| Phase 1 | MarketStatusBadge              | Market status display       |
| Phase 1 | MarketTimeDisplay              | Time remaining display      |
| Phase 1 | MarketHeader                   | Market header with badges   |
| Phase 1 | BinaryProbabilityDisplay       | Binary probability display  |
| Phase 1 | MultiOutcomeProbabilityDisplay | Multi-outcome probability   |
| Phase 1 | ResolvedMarketDisplay          | Resolved market info        |
| Phase 1 | TransactionButton              | Button with loading state   |
| Phase 1 | FormFieldGroup                 | Form field wrapper          |
| Phase 1 | MarketCardSkeleton             | Loading skeleton            |
| Phase 2 | EmptyState                     | Empty state display         |
| Phase 2 | EmptyListState                 | Inline empty list state     |
| Phase 2 | ProgressWithSteps              | Progress with step info     |
| Phase 2 | RefreshButton                  | Refresh button with loading |
| Phase 3 | DatePickerField                | Date picker with label      |
| Phase 3 | FormSelect                     | Select dropdown with label  |
| Phase 3 | CategoryBadge                  | Category badge display      |
| Phase 3 | ShareDisplay                   | Share formatting            |
| Phase 3 | LiquidityIndicator             | Liquidity level display     |
| Phase 3 | StatCard                       | Statistics card             |
| Phase 3 | AlertMessage                   | Alert/warning messages      |
| Phase 4 | IconButton                     | Button with icon            |
| Phase 4 | ConfirmationDialog             | Confirmation dialog         |
| Phase 4 | SearchInput                    | Search input with icon      |
| Phase 4 | FilterTabs                     | Filter tabs with counts     |
| Phase 4 | AnimatedCard                   | Animated card wrapper       |
| Phase 4 | CardGrid                       | Responsive grid layout      |

**Total: 26 reusable components**

### Utility Functions

| Function                 | Purpose                            |
| ------------------------ | ---------------------------------- |
| formatTimeRemaining      | Format milliseconds to time string |
| formatProbability        | Format basis points to percentage  |
| formatProbabilityPercent | Format percentage to string        |
| getOutcomeColor          | Get color class for outcome        |
| getOutcomeBorderColor    | Get border color for trading       |

**Total: 5 utility functions**

---

## Future Opportunities

### Additional Components to Extract

1. **ActionDialog Component**

   - Dialog with form/action pattern
   - Used in: EarlyResolutionButton

2. **MediaUpload Component**

   - Standardized media upload with metadata
   - Used in: UnifiedMarketForm, CreateSealedMarketForm

3. **FeeBreakdown Component**

   - Standardized fee calculation and display
   - Used in: Multiple trading components

4. **OracleBadge Component**

   - Oracle reputation display
   - Used in: MarketCard, BinaryMarketCard

5. **Pagination Component**
   - Standardized pagination controls
   - Used in: AIMarketSuggestions

---

## Conclusion

Phase 4 has successfully extracted interactive components, further reducing code duplication and improving consistency across the application.

**Status:** ✅ Complete
**Date:** 2025-01-XX
**Total Impact:** ~1,045 lines of code eliminated across all phases
**Components Created:** 26 reusable components + 5 utility functions

