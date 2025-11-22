# Blockchain Timestamp Lag Fix

## Problem

The `request_resolution` function in the LMSR market contract is failing with error code 2 (`EMarketNotResolved`) even when local time indicates the `resolve_time` has passed. This occurs because:

1. **Blockchain timestamp lag**: The blockchain's `ctx.epoch_timestamp_ms()` can lag significantly behind real-world time (observed 170+ seconds in some cases)
2. **Strict contract check**: The contract requires `ctx.epoch_timestamp_ms() >= market.resolve_time` with no tolerance
3. **Insufficient retry duration**: Previous retry logic only waited 100 seconds (20 retries × 5 seconds), which may be less than the blockchain lag

## Error Details

```
MoveAbort(MoveLocation { module: ModuleId { address: ..., name: Identifier("lmsr_market") }, 
  function: 16, instruction: 12, function_name: Some("request_resolution") }, 2)
```

Error code 2 = `EMarketNotResolved` (line 19 in `lmsr_market.move`)
Triggered by: `assert!(ctx.epoch_timestamp_ms() >= market.resolve_time, EMarketNotResolved);` (line 590)

## Solutions Implemented

### 1. Increased Retry Duration
- **Before**: 20 retries × 5 seconds = 100 seconds total
- **After**: 60 retries × 5 seconds = 300 seconds (5 minutes) total
- This provides sufficient time for the blockchain timestamp to catch up even with significant lag

### 2. Enhanced Diagnostic Logging
- Added blockchain timestamp fetching from latest checkpoint
- Compares local time vs blockchain time vs resolve_time
- Shows actual blockchain lag in seconds
- Calculates time until resolve using blockchain time (more accurate)

### 3. Better Error Messages
- Shows all three timestamps: resolve_time, local time, blockchain time
- Displays blockchain lag explicitly
- Provides actionable guidance if max retries are exceeded

## Configuration

The retry behavior can be configured via environment variables:

- `TIMESTAMP_BUFFER_MS`: Buffer time before querying markets (default: 60000ms = 60 seconds)
- `AUTO_RESOLUTION_INTERVAL_MS`: Polling interval (default: 30000ms = 30 seconds)

The retry count and delay are hardcoded in `autoResolutionHandler.ts`:
- `maxRetries = 60` (5 minutes total)
- `retryDelay = 5000` (5 seconds between retries)

## Possible Issues

### 1. Blockchain Network Lag
- **Symptom**: Consistent failures even after 5 minutes
- **Cause**: Network-wide timestamp synchronization issues
- **Solution**: Increase `maxRetries` or `retryDelay` further

### 2. Checkpoint API Availability
- **Symptom**: Warnings about not being able to fetch blockchain timestamp
- **Cause**: Network issues or API changes
- **Impact**: Non-critical, retries will still work without this diagnostic info

### 3. Contract-Level Solution (Future)
- Consider adding a small buffer in the contract itself (e.g., allow resolution 30 seconds before resolve_time)
- This would require contract upgrade and may not be desirable for security reasons

## Testing

### E2E Test

A comprehensive e2e test has been created at `e2e/src/timestamp-lag.e2e.test.ts`:

```bash
cd e2e
npm run test:timestamp-lag
```

The test:
1. Creates a market with `resolve_time` 30 seconds in the future
2. Waits for `resolve_time` to pass (local time)
3. Attempts to request resolution with retry logic
4. Verifies blockchain timestamp lag and retry behavior
5. Confirms resolution request succeeds after blockchain catches up

### Manual Testing

To test manually:
1. Create a market with a `resolve_time` in the near future
2. Wait for `resolve_time` to pass
3. Observe the oracle service retry behavior
4. Check logs for blockchain timestamp lag information

## Monitoring

Watch for these log patterns:
- `⏳ Market not yet resolvable by chain (MoveAbort 2)` - Normal during retries
- `⚠️  Blockchain lag: Xs behind local time` - Shows actual lag
- `⚠️  Market failed max retries` - Indicates persistent issue

If max retries are consistently exceeded, consider:
1. Increasing `maxRetries` or `retryDelay`
2. Increasing `TIMESTAMP_BUFFER_MS` to wait longer before attempting
3. Investigating network-wide timestamp synchronization issues

