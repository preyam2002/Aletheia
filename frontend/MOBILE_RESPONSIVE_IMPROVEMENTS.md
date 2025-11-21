# Mobile Responsiveness Improvements

## Summary
This document outlines the comprehensive responsive design improvements made to the Aletheia frontend to ensure optimal display and functionality on mobile devices, particularly phone screens.

## Changes Made

### 1. **Main Page (page.tsx)**
- **Recommended Markets Section**
  - Changed grid from `md:grid-cols-2` to `grid-cols-1 sm:grid-cols-2` for single column on mobile
  - Made header layout stack vertically on mobile with proper gap spacing
  - Added responsive text sizing for title and description
  - Made "View All" button full-width on mobile
  - Added flex-shrink-0 to icons to prevent them from being compressed
  - Added break-words for better text wrapping

- **Action Buttons**
  - Made buttons stack vertically on mobile (`flex-col sm:flex-row`)
  - Made buttons full-width on mobile with `w-full sm:w-auto`
  - Shortened button text on mobile screens ("⚡ QUICK MARKET" instead of full text)
  - Added responsive text sizing (`text-xs sm:text-sm`)

### 2. **Market List Component (MarketList.tsx)**
- **Filter Section**
  - Changed layout from `flex-col md:flex-row` to `flex-col sm:flex-row` for earlier responsive breakpoint
  - Made all buttons and controls full-width on mobile
  - Added responsive tab text (abbreviated on mobile: "ACT" instead of "ACTIVE", "RES" instead of "RESOLVED")
  - Added responsive font sizing to tabs (`text-xs sm:text-sm`)

- **Market Grid**
  - Changed from `md:grid-cols-2` to `grid-cols-1 sm:grid-cols-2` for single column on mobile
  - Ensured consistent spacing across all breakpoints

### 3. **Header Component (Header.tsx)**
- Reduced header height on mobile: `h-14 sm:h-16 lg:h-20`
- Adjusted padding for smaller screens: `px-3 sm:px-4 md:px-6`
- Made title smaller on mobile: `text-base sm:text-xl md:text-2xl lg:text-3xl`
- Hide subtitle on very small screens (`hidden sm:block`)
- Added gap spacing to prevent text from touching wallet button
- Added overflow-hidden to prevent horizontal scrolling

### 4. **Main Content Component (MainContent.tsx)**
- Adjusted top padding to match new header heights: `pt-16 sm:pt-20 lg:pt-24`
- Reduced bottom padding on small screens: `pb-20 sm:pb-24`
- Reduced horizontal padding on mobile: `px-3 py-4 sm:px-4 sm:py-6 md:px-8 md:py-8`
- Separated padding controls for better mobile/desktop differentiation

### 5. **Binary Market Card (BinaryMarketCard.tsx)**
- **Card Header**
  - Made title responsive: `text-base sm:text-lg`
  - Added break-words to prevent long titles from overflowing
  - Made creator info stack vertically on small screens: `flex-col xs:flex-row`
  - Added truncate and max-w-full to prevent address overflow

- **Action Buttons**
  - Made action buttons wrap on mobile with flex-wrap
  - Stack buttons vertically on very small screens: `flex-col sm:flex-row`
  - Hide button text on mobile, show only icons: `hidden sm:inline`
  - Added responsive padding: `p-1.5 sm:p-1`
  - Made "Current Probabilities" text smaller on mobile: `text-xs sm:text-sm`

### 6. **Wallet Button Component (WalletButton.tsx)**
- Abbreviated connect button text on mobile:
  - Shows only icon on smallest screens
  - Shows "CONNECT" on xs screens
  - Shows full "CONNECT WALLET" on sm+ screens
- Added flex-shrink-0 to icons to prevent compression
- Made connected account address truncate properly
- Made dropdown menu responsive with max-width: `w-64 sm:w-72 max-w-[calc(100vw-2rem)]`

### 7. **Global CSS (globals.css)**
Added new mobile-specific utility classes:
- `.mobile-break-words` - Better word breaking for mobile
- `.mobile-text-sm` - Responsive small text
- `.mobile-text-base` - Responsive base text
- `.mobile-px` - Responsive horizontal padding
- `.mobile-py` - Responsive vertical padding
- `.touch-target` - Minimum 44px touch targets for mobile

## Breakpoints Used
- **xs**: 480px (for very small phones)
- **sm**: 640px (small tablets and large phones in landscape)
- **md**: 768px (tablets)
- **lg**: 1024px (small desktops)

## Key Principles Applied
1. **Mobile-First Approach**: Start with mobile layout, then enhance for larger screens
2. **Progressive Enhancement**: Add features and complexity as screen size increases
3. **Touch-Friendly**: Ensure all interactive elements have adequate touch targets (min 44px)
4. **Readable Text**: Adjusted font sizes for better readability on small screens
5. **No Horizontal Scroll**: Ensured all content fits within viewport width
6. **Flexible Layouts**: Used flexbox and grid with responsive breakpoints
7. **Icon-First**: On mobile, prioritize icons over text to save space

## Testing Recommendations
To verify these changes work correctly, test on:
1. iPhone SE (375px width) - smallest common modern phone
2. iPhone 12/13 Pro (390px width)
3. iPhone 12/13 Pro Max (428px width)
4. Samsung Galaxy (various widths 360px-412px)
5. Tablet sizes (768px-1024px)

## Notes
- CSS warnings about `@apply` are false positives from the CSS language server - they're Tailwind CSS directives and work correctly
- E2E test errors in `sealed-lmsr.e2e.test.ts` are unrelated to these responsive improvements
