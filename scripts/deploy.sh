#!/bin/bash

# Aletheia Contract Deployment Script

set -e

update_env_var() {
    local file_path=$1
    local key=$2
    local value=$3

    if [ ! -f "$file_path" ]; then
        touch "$file_path"
    fi

    if grep -q "^${key}=" "$file_path" 2>/dev/null; then
        if [[ "$OSTYPE" == "darwin"* ]]; then
            sed -i '' "s|^${key}=.*|${key}=${value}|" "$file_path"
        else
            sed -i "s|^${key}=.*|${key}=${value}|" "$file_path"
        fi
    else
        echo "${key}=${value}" >> "$file_path"
    fi
}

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
PACKAGE_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "published") | .packageId')

# Extract CommentRegistry ID (created as shared object by init function)
COMMENT_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)CommentRegistry")) | .objectId' | head -1)

# If not found, try looking in created objects
if [ -z "$COMMENT_REGISTRY_ID" ] || [ "$COMMENT_REGISTRY_ID" = "null" ]; then
    COMMENT_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)CommentRegistry")) | .objectId' | head -1)
fi

# Extract ProtocolTreasury ID (created as shared object by init function)
TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)ProtocolTreasury")) | .objectId' | head -1)

# If not found, try looking in created objects
if [ -z "$TREASURY_ID" ] || [ "$TREASURY_ID" = "null" ]; then
    TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)ProtocolTreasury")) | .objectId' | head -1)
fi

# Extract SealedProtocolTreasury ID (for sealed markets)
SEALED_TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)SealedProtocolTreasury")) | .objectId' | head -1)

# If not found, try looking in created objects
if [ -z "$SEALED_TREASURY_ID" ] || [ "$SEALED_TREASURY_ID" = "null" ]; then
    SEALED_TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)SealedProtocolTreasury")) | .objectId' | head -1)
fi

cd ..

echo ""
echo "🛠️ Updating environment files..."

# Detect network from active Sui client config
ACTIVE_ENV=$(sui client active-env 2>/dev/null || echo "testnet")
if [[ "$ACTIVE_ENV" == *"mainnet"* ]]; then
    SUI_NETWORK="mainnet"
    SUI_RPC_URL="https://fullnode.mainnet.sui.io:443"
    WALRUS_PUBLISHER="https://publisher.walrus-mainnet.walrus.space"
    WALRUS_AGGREGATOR="https://aggregator.walrus-mainnet.walrus.space"
else
    SUI_NETWORK="testnet"
    SUI_RPC_URL="https://fullnode.testnet.sui.io:443"
    WALRUS_PUBLISHER="https://publisher.walrus-testnet.walrus.space"
    WALRUS_AGGREGATOR="https://aggregator.walrus-testnet.walrus.space"
fi

# Update root .env with all deployment information
update_env_var ".env" "PACKAGE_ID" "$PACKAGE_ID"
echo "   .env -> PACKAGE_ID=$PACKAGE_ID"

update_env_var ".env" "SUI_NETWORK" "$SUI_NETWORK"
echo "   .env -> SUI_NETWORK=$SUI_NETWORK"

update_env_var ".env" "SUI_RPC_URL" "$SUI_RPC_URL"
echo "   .env -> SUI_RPC_URL=$SUI_RPC_URL"

update_env_var ".env" "WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
echo "   .env -> WALRUS_PUBLISHER=$WALRUS_PUBLISHER"

update_env_var ".env" "WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"
echo "   .env -> WALRUS_AGGREGATOR=$WALRUS_AGGREGATOR"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var ".env" "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
    echo "   .env -> COMMENT_REGISTRY_ID=$COMMENT_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var ".env" "TREASURY_ID" "$TREASURY_ID"
    echo "   .env -> TREASURY_ID=$TREASURY_ID"
fi

# Sealed Markets (SEAL encrypted trading)
update_env_var ".env" "SEALED_LMSR_PACKAGE_ID" "$PACKAGE_ID"
echo "   .env -> SEALED_LMSR_PACKAGE_ID=$PACKAGE_ID"

if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    update_env_var ".env" "SEALED_TREASURY_ID" "$SEALED_TREASURY_ID"
    echo "   .env -> SEALED_TREASURY_ID=$SEALED_TREASURY_ID"
fi

# Update frontend/.env.local with all required Next.js environment variables
update_env_var "frontend/.env.local" "NEXT_PUBLIC_PACKAGE_ID" "$PACKAGE_ID"
echo "   frontend/.env.local -> NEXT_PUBLIC_PACKAGE_ID=$PACKAGE_ID"

update_env_var "frontend/.env.local" "NEXT_PUBLIC_SUI_NETWORK" "$SUI_NETWORK"
echo "   frontend/.env.local -> NEXT_PUBLIC_SUI_NETWORK=$SUI_NETWORK"

update_env_var "frontend/.env.local" "NEXT_PUBLIC_SUI_RPC_URL" "$SUI_RPC_URL"
echo "   frontend/.env.local -> NEXT_PUBLIC_SUI_RPC_URL=$SUI_RPC_URL"

update_env_var "frontend/.env.local" "NEXT_PUBLIC_API_URL" "http://localhost:4001"
echo "   frontend/.env.local -> NEXT_PUBLIC_API_URL=http://localhost:4001"

update_env_var "frontend/.env.local" "NEXT_PUBLIC_WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
echo "   frontend/.env.local -> NEXT_PUBLIC_WALRUS_PUBLISHER=$WALRUS_PUBLISHER"

update_env_var "frontend/.env.local" "NEXT_PUBLIC_WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"
echo "   frontend/.env.local -> NEXT_PUBLIC_WALRUS_AGGREGATOR=$WALRUS_AGGREGATOR"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
    echo "   frontend/.env.local -> NEXT_PUBLIC_COMMENT_REGISTRY_ID=$COMMENT_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_TREASURY_ID" "$TREASURY_ID"
    echo "   frontend/.env.local -> NEXT_PUBLIC_TREASURY_ID=$TREASURY_ID"
fi

# Sealed Markets frontend
update_env_var "frontend/.env.local" "NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID" "$PACKAGE_ID"
echo "   frontend/.env.local -> NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID=$PACKAGE_ID"

if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_SEALED_TREASURY_ID" "$SEALED_TREASURY_ID"
    echo "   frontend/.env.local -> NEXT_PUBLIC_SEALED_TREASURY_ID=$SEALED_TREASURY_ID"
fi

# Update backend/.env
update_env_var "backend/.env" "PACKAGE_ID" "$PACKAGE_ID"
echo "   backend/.env -> PACKAGE_ID=$PACKAGE_ID"

update_env_var "backend/.env" "SEALED_LMSR_PACKAGE_ID" "$PACKAGE_ID"
echo "   backend/.env -> SEALED_LMSR_PACKAGE_ID=$PACKAGE_ID"

update_env_var "backend/.env" "SUI_RPC_URL" "$SUI_RPC_URL"
echo "   backend/.env -> SUI_RPC_URL=$SUI_RPC_URL"

# Update oracle/.env
update_env_var "oracle/.env" "PACKAGE_ID" "$PACKAGE_ID"
echo "   oracle/.env -> PACKAGE_ID=$PACKAGE_ID"

echo ""
echo "✅ Deployment successful!"
echo ""
echo "📝 Deployment Summary:"
echo "  Package ID: $PACKAGE_ID"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "  Comment Registry ID: $COMMENT_REGISTRY_ID"
else
    echo "  ⚠️  Comment Registry ID not found"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    echo "  Treasury ID: $TREASURY_ID"
else
    echo "  ⚠️  Treasury ID not found"
fi
if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    echo "  Sealed Treasury ID: $SEALED_TREASURY_ID"
else
    echo "  ⚠️  Sealed Treasury ID not found (sealed_lmsr module may not have init)"
fi
echo ""
echo "🗂️  Environment files updated automatically:"
echo ""
echo "  .env:"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo "    SUI_NETWORK=$SUI_NETWORK"
echo "    SUI_RPC_URL=$SUI_RPC_URL"
echo "    WALRUS_PUBLISHER=$WALRUS_PUBLISHER"
echo "    WALRUS_AGGREGATOR=$WALRUS_AGGREGATOR"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "    COMMENT_REGISTRY_ID=$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    echo "    TREASURY_ID=$TREASURY_ID"
fi
echo "    SEALED_LMSR_PACKAGE_ID=$PACKAGE_ID"
if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    echo "    SEALED_TREASURY_ID=$SEALED_TREASURY_ID"
fi
echo ""
echo "  frontend/.env.local:"
echo "    NEXT_PUBLIC_PACKAGE_ID=$PACKAGE_ID"
echo "    NEXT_PUBLIC_SUI_NETWORK=$SUI_NETWORK"
echo "    NEXT_PUBLIC_SUI_RPC_URL=$SUI_RPC_URL"
echo "    NEXT_PUBLIC_API_URL=http://localhost:4001"
echo "    NEXT_PUBLIC_WALRUS_PUBLISHER=$WALRUS_PUBLISHER"
echo "    NEXT_PUBLIC_WALRUS_AGGREGATOR=$WALRUS_AGGREGATOR"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "    NEXT_PUBLIC_COMMENT_REGISTRY_ID=$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    echo "    NEXT_PUBLIC_TREASURY_ID=$TREASURY_ID"
fi
echo "    NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID=$PACKAGE_ID"
if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    echo "    NEXT_PUBLIC_SEALED_TREASURY_ID=$SEALED_TREASURY_ID"
fi
echo ""
echo "  backend/.env:"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo "    SEALED_LMSR_PACKAGE_ID=$PACKAGE_ID"
echo "    SUI_RPC_URL=$SUI_RPC_URL"
echo ""
echo "  oracle/.env:"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo ""
echo "🔍 View on Sui Explorer:"
echo "  Package: https://suiscan.xyz/$SUI_NETWORK/object/$PACKAGE_ID"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "  Comment Registry: https://suiscan.xyz/$SUI_NETWORK/object/$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    echo "  Treasury: https://suiscan.xyz/$SUI_NETWORK/object/$TREASURY_ID"
fi
if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    echo "  Sealed Treasury: https://suiscan.xyz/$SUI_NETWORK/object/$SEALED_TREASURY_ID"
fi
echo ""
