# Fee System Upgrade Guide

## Overview

This upgrade adds a comprehensive fee system to the LMSR prediction markets. The system collects a 0.3% trading fee on all share purchases, ensuring platform sustainability while maintaining fair pricing for users.

## What Changed

### 1. **New Structures**

#### ProtocolTreasury
```move
public struct ProtocolTreasury has key {
    id: UID,
    balance: Balance<SUI>,
    total_fees_collected: u64,
    admin: address,
}
```
- **Shared object** that holds all collected trading fees
- Tracks total fees collected across all markets
- Has an admin who can withdraw fees

#### AdminCap
```move
public struct AdminCap has key, store {
    id: UID,
}
```
- Capability object required to withdraw protocol fees
- Transferred to contract deployer on initialization

### 2. **Market Changes**

Added `total_fees_paid` field to track fees collected from each market:
```move
public struct SimpleLMSRMarket has key {
    // ... existing fields
    total_fees_paid: u64, // NEW: Total fees collected from this market
    // ... rest of fields
}
```

### 3. **Fee Configuration**

```move
const TRADING_FEE_BPS: u64 = 30; // 0.3% trading fee (30 basis points)
```

### 4. **Updated Functions**

#### buy_yes() and buy_no()
- **NEW PARAMETER**: `treasury: &mut ProtocolTreasury`
- Calculates 0.3% fee on each trade
- Splits payment into market price + fee
- Sends fee to protocol treasury
- Emits `FeeCollected` event

**Old signature:**
```move
public fun buy_yes(
    market: &mut SimpleLMSRMarket,
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
)
```

**New signature:**
```move
public fun buy_yes(
    market: &mut SimpleLMSRMarket,
    treasury: &mut ProtocolTreasury,  // NEW
    quantity: u64,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
)
```

### 5. **New Admin Functions**

#### withdraw_fees()
```move
public fun withdraw_fees(
    treasury: &mut ProtocolTreasury,
    _admin_cap: &AdminCap,
    amount: u64,
    ctx: &mut TxContext,
)
```
Withdraw a specific amount of fees (admin only).

#### withdraw_all_fees()
```move
public fun withdraw_all_fees(
    treasury: &mut ProtocolTreasury,
    admin_cap: &AdminCap,
    ctx: &mut TxContext,
)
```
Withdraw all accumulated fees (admin only).

#### update_treasury_admin()
```move
public fun update_treasury_admin(
    treasury: &mut ProtocolTreasury,
    _admin_cap: &AdminCap,
    new_admin: address,
    ctx: &TxContext,
)
```
Transfer admin role to a new address.

### 6. **New Events**

#### FeeCollected
```move
public struct FeeCollected has copy, drop {
    market_id: ID,
    trader: address,
    fee_amount: u64,
    total_market_fees: u64,
}
```

#### FeesWithdrawn
```move
public struct FeesWithdrawn has copy, drop {
    admin: address,
    amount: u64,
    remaining_balance: u64,
}
```

#### Updated SharesPurchased
```move
public struct SharesPurchased has copy, drop {
    market_id: ID,
    buyer: address,
    side: bool,
    quantity: u64,
    cost: u64,
    fee: u64,  // NEW: Fee amount
    new_probability: u64,
}
```

### 7. **New View Functions**

```move
public fun get_treasury_balance(treasury: &ProtocolTreasury): u64
public fun get_total_fees_collected(treasury: &ProtocolTreasury): u64
public fun get_treasury_admin(treasury: &ProtocolTreasury): address
public fun get_market_fees_paid(market: &SimpleLMSRMarket): u64
```

## How It Works

### Fee Calculation

For every trade:
1. Calculate LMSR price: `price = new_cost - current_cost`
2. Calculate fee: `fee = price × 0.003` (0.3%)
3. Total cost: `price + fee`
4. Split payment:
   - `price` → Market balance (used for redemptions)
   - `fee` → Protocol treasury

### Example Trade

**User wants to buy 10 YES shares:**
- LMSR price: 5.000 SUI
- Fee (0.3%): 0.015 SUI
- **Total payment: 5.015 SUI**

Distribution:
- 5.000 SUI → Market balance
- 0.015 SUI → Protocol treasury

### Auto-Redemption

**No changes needed!** The auto-redemption system continues to work:
1. Winners receive 1:1 payout from market balance
2. Creator receives remaining market balance
3. Protocol fees stay in treasury (separate)

## Deployment Instructions

### 1. Build the Contract

```bash
cd contracts
sui move build
```

### 2. Deploy to Network

```bash
sui client publish --gas-budget 100000000
```

**Save these IDs from deployment:**
- Package ID
- ProtocolTreasury object ID
- OracleCapability object ID
- AdminCap object ID

### 3. Update Environment Variables

```bash
# .env
NEXT_PUBLIC_PACKAGE_ID=<new-package-id>
NEXT_PUBLIC_TREASURY_ID=<treasury-object-id>
ORACLE_CAP_ID=<oracle-capability-id>
ADMIN_CAP_ID=<admin-capability-id>
```

### 4. Update Frontend

The frontend needs to pass the treasury object to all trading functions.

**Update trading transactions:**

```typescript
// OLD
tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::buy_yes`,
  arguments: [
    tx.object(marketId),
    tx.pure.u64(quantity),
    payment,
  ],
});

// NEW
tx.moveCall({
  target: `${PACKAGE_ID}::lmsr_simple::buy_yes`,
  arguments: [
    tx.object(marketId),
    tx.object(process.env.NEXT_PUBLIC_TREASURY_ID!), // NEW
    tx.pure.u64(quantity),
    payment,
  ],
});
```

### 5. Update Price Calculation UI

Show users the total cost including fees:

```typescript
const price = calculateLMSRPrice(market, quantity, side);
const fee = price * 0.003; // 0.3%
const totalCost = price + fee;

// Display to user:
// Price: {price} tokens
// Fee (0.3%): {fee} tokens
// Total: {totalCost} tokens
```

## Migration from Old Contract

### For Existing Markets

**IMPORTANT:** Old markets will continue to function but won't collect fees. Options:

1. **Keep old markets running** - Let them resolve naturally without fees
2. **Create new equivalent markets** - Migrate users to new fee-enabled markets
3. **Hybrid approach** - Keep old markets, create new ones going forward

### For New Markets

All new markets created after deployment will automatically collect fees.

## Admin Operations

### Check Treasury Balance

```bash
sui client call \
  --package <PACKAGE_ID> \
  --module lmsr_simple \
  --function get_treasury_balance \
  --args <TREASURY_ID>
```

### Withdraw Fees

```bash
sui client call \
  --package <PACKAGE_ID> \
  --module lmsr_simple \
  --function withdraw_all_fees \
  --args <TREASURY_ID> <ADMIN_CAP_ID> \
  --gas-budget 10000000
```

### Transfer Admin Rights

```bash
sui client call \
  --package <PACKAGE_ID> \
  --module lmsr_simple \
  --function update_treasury_admin \
  --args <TREASURY_ID> <ADMIN_CAP_ID> <NEW_ADMIN_ADDRESS> \
  --gas-budget 10000000
```

## Economic Model

### Revenue Sharing

With 0.3% fees:
- Protocol earns sustainable revenue
- Creators get remaining liquidity (initial deposit + trading volume - redemptions)
- Users pay minimal fees for fair price discovery

### Example Market Economics

**Market Setup:**
- Creator deposit: 693 tokens (b=1000)
- Trading volume: 10,000 tokens
- Fees collected: 30 tokens (0.3% of volume)
- Winners redeem: 8,000 tokens
- Remaining to creator: 693 + 10,000 - 8,000 = 2,693 tokens

**Distribution:**
- Protocol revenue: 30 tokens (0.3% of volume)
- Creator profit: 2,000 tokens (2,693 - 693 initial)
- Creator ROI: ~289%

### Fee Adjustments

To change the fee rate, modify:
```move
const TRADING_FEE_BPS: u64 = 30; // Change this value
```

**Examples:**
- 10 BPS = 0.1%
- 30 BPS = 0.3% (current)
- 50 BPS = 0.5%
- 100 BPS = 1.0%

## Testing Checklist

- [ ] Deploy contract to testnet
- [ ] Create test market
- [ ] Buy YES shares - verify fee collected
- [ ] Buy NO shares - verify fee collected
- [ ] Check treasury balance increases
- [ ] Resolve market
- [ ] Verify auto-redemption works
- [ ] Verify creator receives remaining liquidity
- [ ] Withdraw fees as admin
- [ ] Check all events are emitted correctly

## Troubleshooting

### "EInsufficientPayment" Error
**Cause:** User didn't send enough to cover price + fee
**Solution:** Calculate `totalCost = price + fee` and send that amount

### "ENotAdmin" Error
**Cause:** Non-admin trying to withdraw fees
**Solution:** Only admin with AdminCap can withdraw

### Old markets not collecting fees
**Cause:** Old markets use old contract without fee system
**Solution:** This is expected. Only new markets collect fees.

## Security Considerations

1. **AdminCap is powerful** - Store securely, consider multisig
2. **Treasury is shared object** - Anyone can read balance
3. **Fee rate is hardcoded** - Requires redeployment to change
4. **No emergency pause** - Consider adding if needed

## Future Enhancements

Potential improvements:
1. **Dynamic fee rates** - Different fees per market
2. **Fee rebates** - Reward high-volume traders
3. **Revenue sharing** - Split fees with market creators
4. **Fee burning** - Deflationary tokenomics
5. **Governance** - Community control of fee rates

## Questions?

Contact the development team or open an issue on GitHub.
