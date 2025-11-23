#!/bin/sh
# Init script for Nautilus Oracle enclave
# Based on official Nautilus framework pattern

# Don't use set -e - we want to continue even if some setup steps fail
# set -e

echo "🚀 Nautilus Oracle init script starting..."

# Setup loopback networking (required for localhost)
# Try multiple methods for compatibility - this is CRITICAL
echo "Setting up loopback interface..."
if command -v ip >/dev/null 2>&1; then
    ip link set dev lo up 2>&1 || true
    sleep 1
    ip addr add 127.0.0.1/8 dev lo 2>&1 || true
    ip link set dev lo up 2>&1 || true
    echo "Loopback configured with 'ip' command"
elif command -v busybox >/dev/null 2>&1; then
    busybox ip link set dev lo up 2>&1 || true
    sleep 1
    busybox ip addr add 127.0.0.1/8 dev lo 2>&1 || true
    busybox ip link set dev lo up 2>&1 || true
    echo "Loopback configured with 'busybox ip' command"
else
    echo "⚠️  Warning: neither 'ip' nor 'busybox' found. Loopback interface may be down!"
fi

# Verify loopback is up
if ip link show lo 2>/dev/null | grep -q "UP" || busybox ip link show lo 2>/dev/null | grep -q "UP"; then
    echo "✓ Loopback interface is UP"
else
    echo "⚠️  Warning: Loopback interface may not be UP"
fi

# Setup /etc/hosts
echo "127.0.0.1 localhost" > /etc/hosts 2>/dev/null || true

# Setup DNS (critical for external connectivity)
# Use parent instance's DNS or public DNS
echo "nameserver 8.8.8.8" > /etc/resolv.conf 2>/dev/null || true
echo "nameserver 8.8.4.4" >> /etc/resolv.conf 2>/dev/null || true

# --- OUTBOUND PROXY SETUP ---
# Map external domains to local loopback IPs and forward to Host VSOCK ports
# Host must be running setup-network-proxy.sh (listening on 8001, 8002, 8003)

# 1. OpenAI (api.openai.com -> 127.0.0.2 -> VSOCK:3:8001)
echo "127.0.0.2 api.openai.com" >> /etc/hosts
socat TCP-LISTEN:443,bind=127.0.0.2,fork VSOCK-CONNECT:3:8001 &
echo "Started OpenAI proxy (127.0.0.2:443 -> VSOCK:8001)"

# 2. Walrus (aggregator.walrus-testnet.walrus.space -> 127.0.0.3 -> VSOCK:3:8002)
echo "127.0.0.3 aggregator.walrus-testnet.walrus.space" >> /etc/hosts
socat TCP-LISTEN:443,bind=127.0.0.3,fork VSOCK-CONNECT:3:8002 &
echo "Started Walrus proxy (127.0.0.3:443 -> VSOCK:8002)"

# 3. Sui (fullnode.testnet.sui.io -> 127.0.0.4 -> VSOCK:3:8003)
echo "127.0.0.4 fullnode.testnet.sui.io" >> /etc/hosts
socat TCP-LISTEN:443,bind=127.0.0.4,fork VSOCK-CONNECT:3:8003 &
echo "Started Sui proxy (127.0.0.4:443 -> VSOCK:8003)"

# Load environment variables if they exist in start-oracle.sh (baked in by Dockerfile)
if [ -f /usr/local/bin/start-oracle.sh ]; then
    echo "Loading baked-in environment variables..."
    # Extract export lines and source them
    grep "export" /usr/local/bin/start-oracle.sh > /tmp/env_vars.sh
    . /tmp/env_vars.sh
fi

# Display environment (for debugging, remove in production)
echo "Environment variables:"
env | grep -E "OPENAI|WALRUS|SUI|PACKAGE|ORACLE" || echo "No oracle env vars found"

# Forward VSOCK to TCP (inside enclave)
# This allows the server to bind to TCP while receiving via VSOCK
if command -v socat >/dev/null 2>&1; then
    echo "Setting up VSOCK to TCP forwarding..."
    socat VSOCK-LISTEN:3000,reuseaddr,fork TCP:localhost:3000 &
    SOCAT_PID=$!
    echo "Socat started (PID: $SOCAT_PID)"
else
    echo "⚠️  Warning: socat not found, VSOCK forwarding disabled"
fi

# Start the oracle server
echo "Starting oracle server..."
exec /usr/local/bin/oracle



# - {address: api.openai.com, port: 443}
# - {address: fullnode.testnet.sui.io, port: 443}
# - {address: aggregator.walrus-testnet.walrus.space, port: 443}
#   - host: "api.openai.com"
#     port: 443
#   - host: "<SUI_RPC_HOST>"
#     port: 443
#   - host: "<WALRUS_RPC_HOST>"
#     port: 443
#   - host: "kms.eu-north-1.amazonaws.com"
#     port: 443
