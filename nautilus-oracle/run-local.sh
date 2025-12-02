#!/bin/bash
# Script to run Nautilus Oracle locally for testing

set -e

echo "🚀 Starting Nautilus Oracle locally..."

# Check if required environment variables are set
if [ -z "$OPENAI_API_KEY" ]; then
    echo "❌ Error: OPENAI_API_KEY not set"
    exit 1
fi

if [ -z "$PACKAGE_ID" ]; then
    echo "❌ Error: PACKAGE_ID not set"
    exit 1
fi

if [ -z "$ORACLE_CAP_ID" ]; then
    echo "❌ Error: ORACLE_CAP_ID not set"
    exit 1
fi

# Set defaults for optional variables
export WALRUS_AGGREGATOR_URL="${WALRUS_AGGREGATOR_URL:-https://aggregator.walrus-testnet.walrus.space}"
export SUI_RPC_URL="${SUI_RPC_URL:-https://fullnode.testnet.sui.io:443}"

echo "📋 Configuration:"
echo "   WALRUS_AGGREGATOR_URL: $WALRUS_AGGREGATOR_URL"
echo "   SUI_RPC_URL: $SUI_RPC_URL"
echo "   PACKAGE_ID: $PACKAGE_ID"
echo "   ORACLE_CAP_ID: $ORACLE_CAP_ID"
echo ""

# Check if port 3000 is in use
if lsof -ti:3000 > /dev/null 2>&1; then
    echo "⚠️  Port 3000 is already in use. Attempting to free it..."
    lsof -ti:3000 | xargs kill -9 2>/dev/null || true
    sleep 2
fi

echo "🔨 Building and starting oracle..."
echo "   (Note: Attestation endpoints will fail outside Nitro Enclave)"
echo ""

# Run the oracle
cargo run





