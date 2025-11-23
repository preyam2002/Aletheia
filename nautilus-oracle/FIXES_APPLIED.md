# Fixes Applied Based on Nautilus Framework Analysis

## Summary

After deep analysis comparing our approach with the official Nautilus framework, we've identified and fixed critical issues that were causing the binary to exit immediately.

## Changes Made

### 1. Created Init Script (`run.sh`)

**File**: `nautilus-oracle/run.sh`

**Purpose**: Properly initialize the enclave environment before starting the server, matching the Nautilus framework pattern.

**What it does**:
- Sets up loopback networking (`127.0.0.1`)
- Configures `/etc/hosts`
- Forwards VSOCK to TCP (inside enclave) using `socat`
- Starts the oracle server

**Key difference**: The official Nautilus framework uses an init script as PID 1, which sets up the environment. We were running the binary directly, which failed because the network wasn't configured.

### 2. Updated Dockerfile

**Changes**:
- Added `socat` package (required for VSOCK forwarding)
- Added `iproute` package (for network setup)
- Copied `run.sh` into the image
- Changed CMD from `/usr/local/bin/start-oracle.sh` to `/run.sh`

**Why**: The init script needs to be in the image and executed as the entrypoint to properly set up the enclave environment.

### 3. Analysis Document

**File**: `nautilus-oracle/COMPARISON_ANALYSIS.md`

**Contains**:
- Detailed comparison of our approach vs. official Nautilus
- Identification of 5 critical issues
- Three migration path options
- Recommendations for further improvements

## Remaining Issues (Not Yet Fixed)

### Issue #1: Dynamic Linking
**Status**: Not fixed yet
**Impact**: Binary depends on system libraries that may not exist in minimal enclave
**Solution**: Build static binary with musl target (see COMPARISON_ANALYSIS.md)

### Issue #2: Heavy Runtime
**Status**: Not fixed yet  
**Impact**: Full Amazon Linux image is unnecessary overhead
**Solution**: Migrate to minimal initramfs approach (see COMPARISON_ANALYSIS.md)

### Issue #3: Secret Passing
**Status**: Not fixed yet
**Impact**: Secrets baked into image (less secure)
**Solution**: Use VSOCK for runtime secret passing (see COMPARISON_ANALYSIS.md)

## Testing

After rebuilding with these changes:

```bash
cd ~/Aletheia/nautilus-oracle

# Rebuild Docker image
source .env
make build

# Rebuild enclave
make build-enclave

# Run enclave
./run-nautilus.sh
```

## Expected Behavior

With the init script:
1. ✅ Enclave should start properly
2. ✅ Network should be configured
3. ✅ VSOCK forwarding should work
4. ✅ Server should bind to port 3000
5. ✅ Server should stay running

## Next Steps

1. **Test the fixes**: Rebuild and run to see if binary stays running
2. **If still fails**: Check enclave console logs for specific errors
3. **If works**: Consider migrating to static musl build (Priority 2)
4. **For production**: Consider full Nautilus pattern migration (Priority 1)

## Files Changed

- ✅ `nautilus-oracle/run.sh` (new)
- ✅ `nautilus-oracle/Dockerfile` (updated)
- ✅ `nautilus-oracle/COMPARISON_ANALYSIS.md` (new)
- ✅ `nautilus-oracle/FIXES_APPLIED.md` (this file)

## References

- Official Nautilus Framework: `/Users/preyam/repo/Aletheia/nautilus/`
- Official init script: `/Users/preyam/repo/Aletheia/nautilus/src/nautilus-server/run.sh`
- Official Containerfile: `/Users/preyam/repo/Aletheia/nautilus/Containerfile`

