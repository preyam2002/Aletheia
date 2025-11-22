# Position Value Integration Verification Checklist

## Pre-Deployment Checks ✓

- [x] Contract functions compile without errors
- [x] Backend library imports correctly
- [x] Frontend fetches data from updated API
- [x] Environment variables configured in `.env` files

## Post-Deployment Checks

### Backend Tests

- [ ] **Backend starts without errors**
  ```bash
  cd backend
  npm run dev
  # Should start on port 4001 without errors
  ```

- [ ] **Portfolio endpoint returns new fields**
  ```bash
  curl "http://localhost:4001/api/portfolio?address=0x<user_address>"
  # Response should include: actualValue, valueDifference, valueDifferencePercent
  ```

- [ ] **Specific market endpoint returns actual values**
  ```bash
  curl "http://localhost:4001/api/portfolio/0x<marketId>?address=0x<user_address>"
  # Response should include actual value data
  ```

- [ ] **No console errors for MIST/SUI conversions**
  ```bash
  # Check backend logs - should see no MIST conversion warnings
  npm run dev 2>&1 | grep -i "warn\|error"
  ```

### Frontend Tests

- [ ] **Frontend builds without errors**
  ```bash
  cd frontend
  npm run build
  # Should complete without TypeScript errors
  ```

- [ ] **Position card displays actual values**
  - [ ] Navigate to a market where you have a position
  - [ ] Verify "Your Position" card shows values
  - [ ] Check that values load without spinner

- [ ] **Comparison badge appears when needed**
  - [ ] For positions with >5% difference: badge should show
  - [ ] Badge shows `↑ X.X%` or `↓ X.X%`
  - [ ] Badge color matches outcome (green for YES, red for NO)

- [ ] **Approximate value shows when significant difference**
  - [ ] For positions with >2% difference
  - [ ] "Approx: X.XX SUI" appears below shares
  - [ ] Different from main displayed value

### On-Chain Tests

- [ ] **Contract functions are callable**
  ```bash
  # Use the verification script
  npx tsx scripts/verify-position-values.ts <marketId> <userAddress>

  # Expected output:
  # - Market info loads
  # - Position values display
  # - No errors in console
  ```

- [ ] **Contract returns sensible values**
  - [ ] `beforeFee` > `afterFee` (fees are deducted)
  - [ ] `afterFee` is reasonable (usually < `shares`)
  - [ ] No overflow/underflow errors

## Data Validation Tests

### Test Case 1: New Market (Low Liquidity)
- Create a new market
- Probability should be ~50% initially
- User's first trade: actual ≈ approximate (difference < 2%)
- Subsequent trades: verify actual differs appropriately

### Test Case 2: Large Position
- Buy significant shares (>10% of market liquidity)
- Check actual vs approximate difference
- Actual should be < approximate (you've moved price up)

### Test Case 3: Volatile Market
- Market where probability moved >20%
- Check positions created early vs positions created recently
- Early positions should show larger discrepancies

### Test Case 4: After Selling
- Buy shares, then sell some
- Remaining shares should have updated actual value
- Value should increase (less shares = less impact on price)

## Integration Tests

- [ ] **Database persistence**
  - [ ] Make a trade
  - [ ] Wait 5 seconds (cache expires)
  - [ ] Refresh portfolio page
  - [ ] Values should remain consistent

- [ ] **Concurrent requests**
  - [ ] Open portfolio page in 2 browser tabs
  - [ ] Should not cause duplicate on-chain queries
  - [ ] Cache should serve both requests

- [ ] **Error handling**
  - [ ] Test with invalid market ID → graceful fallback
  - [ ] Test with no positions → should return empty array
  - [ ] Test with resolved market → should use approximation

## Performance Tests

- [ ] **Portfolio load time < 3 seconds**
  ```bash
  # Check Network tab in DevTools
  # /api/portfolio/ request should complete in <2s
  ```

- [ ] **Subsequent requests < 1 second**
  ```bash
  # After first load, refresh should be faster (cached)
  ```

- [ ] **No N+1 queries**
  ```bash
  # Check backend logs
  # Should see batched queries, not individual queries per position
  ```

## Logging & Monitoring

- [ ] **Check backend logs for discrepancies**
  ```bash
  npm run dev 2>&1 | grep "discrepancy"
  # Should see log when difference > 5%
  ```

- [ ] **Verify no excessive on-chain calls**
  ```bash
  npm run dev 2>&1 | grep "devInspect\|calculate_position"
  # Should see calls only on first request (then cache)
  ```

- [ ] **Monitor error logs**
  ```bash
  npm run dev 2>&1 | grep -i "error"
  # Should be minimal/none during normal operation
  ```

## User-Facing Tests

- [ ] **Position value badges render correctly**
  - [ ] Badge appears/disappears appropriately
  - [ ] Numbers format correctly (6 decimals)
  - [ ] Colors match outcome type

- [ ] **No UI jank or flashing**
  - [ ] Values load smoothly
  - [ ] No layout shifts
  - [ ] No flickering between old/new values

- [ ] **Mobile responsive**
  - [ ] Cards stack properly on mobile
  - [ ] Badge fits on small screens
  - [ ] All text readable

## Rollback Tests

If you need to revert:

- [ ] Comment out `getActualPositionValue` calls in `portfolio.ts`
- [ ] Frontend will gracefully fall back to approximation
- [ ] No database changes needed (all in-memory caching)

## Documentation Verification

- [ ] Read `/docs/POSITION_VALUE_VERIFICATION.md`
- [ ] Read `/docs/INTEGRATION_SUMMARY.md`
- [ ] Run example commands from verification script
- [ ] Update team on new feature

## Sign-Off Checklist

- [ ] All tests above completed successfully
- [ ] No critical errors in backend logs
- [ ] No critical errors in browser console
- [ ] Portfolio values make sense for your positions
- [ ] Ready to monitor in production

---

## Troubleshooting

### Backend Returns `actualValue: 0`

**Cause:** Package ID not set or contract not deployed
**Fix:**
1. Verify `PACKAGE_ID` in `.env`
2. Verify contract deployed to testnet
3. Check RPC URL is correct

### Frontend Shows Old Values

**Cause:** Cache not cleared
**Fix:**
1. Refresh browser (Cmd+Shift+R on Mac, Ctrl+Shift+R on Windows)
2. Clear browser cache
3. Check backend is running

### Huge Differences (>50%)

**Cause:** Market liquidity very low or position very large
**Fix:**
1. Check market `liquidity_param` is reasonable (>0.1 SUI)
2. Check position size relative to total market size
3. Query on-chain: `sui client object <marketId>`

### Backend Timeout

**Cause:** On-chain query taking too long
**Fix:**
1. Increase RPC timeout in `positionValue.ts`
2. Check RPC endpoint availability
3. Reduce number of concurrent requests

### TypeScript Errors

**Cause:** Missing type definitions
**Fix:**
```bash
# Rebuild
npm run build

# Clear cache
rm -rf node_modules/.vite
npm run dev
```

---

**Last Updated:** November 22, 2025
**Status:** Ready for Testing
