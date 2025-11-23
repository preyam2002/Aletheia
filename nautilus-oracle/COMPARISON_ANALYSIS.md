# Deep Analysis: Our Approach vs Official Nautilus Framework

## Executive Summary

**Critical Finding**: Our approach differs significantly from the official Nautilus framework in several key areas that likely explain why the binary exits immediately. The official framework uses a **minimal initramfs-based enclave** with a custom init script, while we're using a **full Docker-based approach** that may not be properly configured for Nitro Enclaves.

---

## 1. Build System Comparison

### Official Nautilus Framework

**Approach**: StageX-based reproducible builds
- Uses **StageX images** (deterministic, hermetic build toolchain)
- Builds **statically linked musl binary** (`x86_64-unknown-linux-musl`)
- Creates **initramfs (cpio archive)** with minimal runtime
- Uses **custom Linux kernel** from `user-linux-nitro`
- Builds EIF directly with `eif_build` tool
- **Init script** (`run.sh`) is embedded in initramfs

**Key Build Flags**:
```dockerfile
ENV TARGET=x86_64-unknown-linux-musl
ENV RUSTFLAGS="-C target-feature=+crt-static -C relocation-model=static"
```

**Init Process**:
- Kernel cmdline: `nit.target=/run.sh`
- `run.sh` is executed as PID 1 (init process)
- Sets up networking, waits for secrets via VSOCK, starts server

### Our Approach

**Approach**: Docker-based with Amazon Linux
- Uses **standard Docker images** (rust:1.75, amazonlinux:2023)
- Builds **dynamically linked binary** (GNU libc)
- Creates **full Docker image** with Amazon Linux base
- Uses **standard Docker-to-EIF conversion** via `nitro-cli build-enclave`
- **Startup script** (`start-oracle.sh`) is in Docker image

**Key Differences**:
- ❌ **Not statically linked** - depends on system libraries
- ❌ **Full OS image** - Amazon Linux is heavy for enclave
- ❌ **No initramfs** - standard Docker container
- ❌ **No custom init** - relies on Docker's CMD

---

## 2. Runtime Environment Comparison

### Official Nautilus Framework

**Runtime**:
- **Minimal initramfs** with only essential tools:
  - `busybox` (minimal shell and utilities)
  - `musl` (C library)
  - `socat` (for VSOCK forwarding)
  - `jq` (for JSON parsing)
  - `python3` (for traffic forwarding)
  - Binary: `/nautilus-server`

**Init Script (`run.sh`)**:
```bash
#!/bin/sh
# 1. Sets up loopback networking
busybox ip addr add 127.0.0.1/32 dev lo
busybox ip link set dev lo up

# 2. Configures /etc/hosts
echo "127.0.0.1   localhost" > /etc/hosts

# 3. Receives secrets via VSOCK (port 7777)
JSON_RESPONSE=$(socat - VSOCK-LISTEN:7777,reuseaddr)
# Parses and exports as env vars

# 4. Forwards VSOCK to TCP (inside enclave)
socat VSOCK-LISTEN:3000,reuseaddr,fork TCP:localhost:3000 &

# 5. Starts the server
/nautilus-server
```

**Key Points**:
- ✅ **Minimal runtime** - only what's needed
- ✅ **Proper init** - sets up environment before server
- ✅ **VSOCK forwarding** - handled inside enclave
- ✅ **Secrets via VSOCK** - secure secret passing

### Our Approach

**Runtime**:
- **Full Amazon Linux 2023** image
- Standard systemd/init (if any)
- Binary: `/usr/local/bin/oracle`
- Startup script: `/usr/local/bin/start-oracle.sh`

**Startup Script**:
```bash
#!/bin/sh
export RUST_LOG=info
export OPENAI_API_KEY='...'
# ... other env vars
exec /usr/local/bin/oracle
```

**Key Issues**:
- ❌ **No init script** - binary runs directly
- ❌ **No network setup** - loopback may not be configured
- ❌ **No VSOCK forwarding** - handled outside enclave (socat on parent)
- ❌ **Heavy runtime** - full OS overhead

---

## 3. Binary Compilation Comparison

### Official Nautilus Framework

**Compilation**:
```dockerfile
ENV TARGET=x86_64-unknown-linux-musl
ENV RUSTFLAGS="-C target-feature=+crt-static -C relocation-model=static"
RUN cargo build --locked --no-default-features --features $ENCLAVE_APP --release --target "$TARGET"
```

**Result**:
- ✅ **Statically linked** - no external dependencies
- ✅ **musl libc** - minimal C library
- ✅ **Self-contained** - runs in minimal environment

### Our Approach

**Compilation**:
```dockerfile
FROM rust:1.75 as builder
# ... standard build
RUN cargo build --release
```

**Result**:
- ❌ **Dynamically linked** - depends on system libraries
- ❌ **GNU libc** - requires full glibc environment
- ❌ **System dependencies** - may fail in minimal enclave

---

## 4. EIF Build Process Comparison

### Official Nautilus Framework

**Process**:
1. Build static binary
2. Create initramfs with:
   - Binary
   - Init script (`run.sh`)
   - Minimal tools (busybox, socat, jq, python)
   - CA certificates
3. Build EIF with:
   - Custom kernel (`bzImage`)
   - Initramfs (`rootfs.cpio`)
   - Kernel cmdline: `nit.target=/run.sh`

**Command**:
```bash
eif_build \
    --kernel /bzImage \
    --kernel_config /linux.config \
    --ramdisk /build_cpio/rootfs.cpio \
    --cmdline 'nit.target=/run.sh'
```

### Our Approach

**Process**:
1. Build Docker image
2. Convert Docker image to EIF using `nitro-cli build-enclave`
3. Docker's CMD becomes the entrypoint

**Command**:
```bash
nitro-cli build-enclave \
    --docker-uri nautilus-oracle:latest \
    --output-file oracle.eif
```

**Issues**:
- ❌ **No custom init** - uses Docker's default
- ❌ **No initramfs control** - Docker handles it
- ❌ **Heavy image** - full OS included

---

## 5. Main Function Comparison

### Official Nautilus Framework

**Main Function**:
```rust
#[tokio::main]
async fn main() -> Result<()> {
    let eph_kp = Ed25519KeyPair::generate(&mut rand::thread_rng());
    let api_key = std::env::var("API_KEY").expect("API_KEY must be set");
    let state = Arc::new(AppState { eph_kp, api_key });
    
    let app = Router::new()
        .route("/", get(ping))
        .route("/get_attestation", get(get_attestation))
        .route("/process_data", post(process_data))
        .route("/health_check", get(health_check))
        .with_state(state)
        .layer(cors);
    
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await?;
    info!("listening on {}", listener.local_addr().unwrap());
    axum::serve(listener, app.into_make_service()).await?;
    
    Ok(())
}
```

**Characteristics**:
- ✅ **Simple and direct** - minimal setup
- ✅ **No complex error handling** - relies on init script
- ✅ **Standard axum serve** - straightforward

### Our Approach

**Main Function**:
- Has extensive error handling and panic hooks
- Multiple println! statements for debugging
- Complex async error handling
- Sleep loop at end (for debugging)

**Issues**:
- ⚠️ **Over-engineered** - may mask real issues
- ⚠️ **Debug code** - sleep loop shouldn't be in production

---

## 6. Network Configuration Comparison

### Official Nautilus Framework

**Inside Enclave**:
- Init script sets up loopback: `busybox ip addr add 127.0.0.1/32 dev lo`
- `socat` forwards VSOCK to TCP: `socat VSOCK-LISTEN:3000,reuseaddr,fork TCP:localhost:3000 &`
- Server binds to `0.0.0.0:3000` (TCP)

**Outside Enclave**:
- Parent EC2 runs `vsock-proxy` or similar to forward TCP to VSOCK

### Our Approach

**Inside Enclave**:
- ❌ **No network setup** - assumes loopback exists
- ❌ **No VSOCK forwarding** - expects direct TCP access (won't work)

**Outside Enclave**:
- Parent EC2 runs `socat` to bridge TCP to VSOCK
- This is backwards - should be inside enclave

---

## 7. Critical Issues Identified

### Issue #1: Missing Init Script
**Problem**: Our binary runs directly without proper initialization
**Impact**: Network may not be set up, environment not configured
**Solution**: Create `run.sh` init script like Nautilus

### Issue #2: Dynamic Linking
**Problem**: Binary depends on system libraries that may not exist in minimal enclave
**Impact**: Binary may fail to start or crash immediately
**Solution**: Build static binary with musl target

### Issue #3: No VSOCK Forwarding Inside Enclave
**Problem**: Server binds to TCP but enclave only has VSOCK
**Impact**: Server can't receive connections
**Solution**: Add socat forwarding inside enclave (in init script)

### Issue #4: Heavy Runtime
**Problem**: Full Amazon Linux image is unnecessary
**Impact**: Slower startup, more attack surface
**Solution**: Use minimal initramfs approach

### Issue #5: No Secret Passing Mechanism
**Problem**: Environment variables baked into image (less secure)
**Impact**: Secrets in image, not passed at runtime
**Solution**: Use VSOCK for secret passing (like Nautilus)

---

## 8. Recommended Fixes

### Priority 1: Add Init Script

Create `run.sh`:
```bash
#!/bin/sh
set -e

# Setup loopback
ip addr add 127.0.0.1/32 dev lo || true
ip link set dev lo up || true

# Setup /etc/hosts
echo "127.0.0.1 localhost" > /etc/hosts

# Forward VSOCK to TCP (inside enclave)
socat VSOCK-LISTEN:3000,reuseaddr,fork TCP:localhost:3000 &

# Start server
exec /usr/local/bin/oracle
```

### Priority 2: Build Static Binary

Update Dockerfile:
```dockerfile
ENV TARGET=x86_64-unknown-linux-musl
ENV RUSTFLAGS="-C target-feature=+crt-static -C relocation-model=static"
RUN cargo build --release --target $TARGET
```

### Priority 3: Minimal Runtime

Instead of Amazon Linux, use minimal base:
- Copy only binary and essential tools
- Use busybox for shell utilities
- Include socat for VSOCK forwarding

### Priority 4: Update EIF Build

If using Docker approach, ensure:
- Init script is executable
- CMD points to init script
- Network tools available in image

---

## 9. Migration Path

### Option A: Full Migration to Nautilus Pattern (Recommended)

1. Switch to StageX-based builds
2. Create initramfs with minimal tools
3. Build static musl binary
4. Use custom init script
5. Build EIF with initramfs

**Pros**: Matches official pattern, minimal runtime, secure
**Cons**: More complex, requires StageX setup

### Option B: Hybrid Approach (Faster)

1. Keep Docker build but:
   - Build static musl binary
   - Add init script to image
   - Include socat in image
   - Use init script as CMD

**Pros**: Easier migration, keeps Docker workflow
**Cons**: Still heavier than minimal approach

### Option C: Quick Fix (Immediate)

1. Add init script to current Docker image
2. Ensure socat is installed
3. Update CMD to use init script
4. Test if binary works

**Pros**: Fastest fix
**Cons**: Still has dynamic linking issues

---

## 10. Conclusion

**Root Cause**: Our binary exits immediately because:
1. **No init script** - environment not set up
2. **Network not configured** - loopback may not exist
3. **VSOCK forwarding missing** - server can't receive connections
4. **Dynamic linking** - may fail in minimal enclave environment

**Recommended Action**: Implement Option B (Hybrid Approach) as it provides the quickest path to a working solution while maintaining our Docker-based workflow. Then consider Option A for production.

**Next Steps**:
1. Create `run.sh` init script
2. Update Dockerfile to include socat and init script
3. Test if binary starts with init script
4. If still fails, migrate to static musl build

