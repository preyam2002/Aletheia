#!/bin/bash

# Aletheia Contract Deployment Script

set -e

echo "🚀 Deploying Aletheia Contracts to Sui"
echo "========================================"

# Check if sui CLI is installed
if ! command -v sui &> /dev/null; then
    echo "❌ Error: sui CLI not found. Please install it first."
    echo "Visit: https://docs.sui.io/build/install"
    exit 1
fi

# Build the contracts
echo ""
echo "📦 Building contracts..."
cd contracts
sui move build

# Deploy to testnet
echo ""
echo "🌐 Deploying to Sui testnet..."
echo "This will use your active Sui address and gas coins."
echo ""

DEPLOY_OUTPUT=$(sui client publish --gas-budget 100000000 --json)

# Extract Package ID
PACKAGE_ID=$(echo $DEPLOY_OUTPUT | jq -r '.objectChanges[] | select(.type == "published") | .packageId')

echo ""
echo "✅ Deployment successful!"
echo ""
echo "📝 Package ID: $PACKAGE_ID"
echo ""
echo "⚠️  IMPORTANT: Update your .env files with this Package ID:"
echo ""
echo "  Root .env:"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo ""
echo "  frontend/.env:"
echo "    NEXT_PUBLIC_PACKAGE_ID=$PACKAGE_ID"
echo ""
echo "  oracle/.env:"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo ""
echo "🔍 View on Sui Explorer:"
echo "  https://suiscan.xyz/testnet/object/$PACKAGE_ID"
echo ""
