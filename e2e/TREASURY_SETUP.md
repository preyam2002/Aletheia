# Treasury Setup

## Issue
The `create_treasury_with_coins` function fails because `coin::create_currency` requires one-time witnesses. YES/NO structs are not one-time witnesses (they would need to be in modules named YES and NO respectively).

## Current Status
✅ Move transaction framework ready  
✅ Function `create_treasury_with_coins` added to market_tokens module  
✅ Test script created to call the function  
❌ Function fails due to one-time witness requirement

## Solution Options

### Option 1: Restructure YES/NO as One-Time Witnesses
Create separate modules:
- `module aletheia::YES` with `public struct YES has drop {}`
- `module aletheia::NO` with `public struct NO has drop {}`

Then YES and NO become one-time witnesses automatically.

### Option 2: Use coin_registry (if available)
Check if `coin_registry::new_currency_with_otw` is available in the Sui framework version.

### Option 3: Manual Treasury Creation
Create Treasury manually via test helper or deployment script, then set TREASURY_ID in .env.

## Next Steps
1. Restructure YES/NO modules OR
2. Use coin_registry OR  
3. Create Treasury manually and set TREASURY_ID

For now, the test framework is ready - it just needs TREASURY_ID to be set.
