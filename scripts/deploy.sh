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

cd ..

echo ""
echo "🛠️ Updating environment files..."

update_env_var ".env" "PACKAGE_ID" "$PACKAGE_ID"
echo "   .env -> PACKAGE_ID=$PACKAGE_ID"

update_env_var "frontend/.env.local" "NEXT_PUBLIC_PACKAGE_ID" "$PACKAGE_ID"
echo "   frontend/.env.local -> NEXT_PUBLIC_PACKAGE_ID=$PACKAGE_ID"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
    echo "   frontend/.env.local -> NEXT_PUBLIC_COMMENT_REGISTRY_ID=$COMMENT_REGISTRY_ID"
fi

echo ""
echo "✅ Deployment successful!"
echo ""
echo "📝 Package ID: $PACKAGE_ID"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "📝 Comment Registry ID: $COMMENT_REGISTRY_ID"
else
    echo "⚠️  Comment Registry ID not found in deployment output"
    echo "   Please check the deployment output manually for CommentRegistry object"
fi
echo ""
echo "🗂️  Environment files updated automatically:"
echo "  .env:"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo ""
echo "  frontend/.env.local:"
echo "    NEXT_PUBLIC_PACKAGE_ID=$PACKAGE_ID"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "    NEXT_PUBLIC_COMMENT_REGISTRY_ID=$COMMENT_REGISTRY_ID"
fi
echo ""
echo "  oracle/.env (update manually if you use the oracle service):"
echo "    PACKAGE_ID=$PACKAGE_ID"
echo ""
echo "🔍 View on Sui Explorer:"
echo "  Package: https://suiscan.xyz/testnet/object/$PACKAGE_ID"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "  Comment Registry: https://suiscan.xyz/testnet/object/$COMMENT_REGISTRY_ID"
fi
echo ""
