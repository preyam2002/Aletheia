#!/bin/bash

# Aletheia Contract Deployment Script
# Deploys contracts and updates .env variables in all repos

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

update_env_var() {
    local file_path=$1
    local key=$2
    local value=$3

    if [ ! -f "$file_path" ]; then
        touch "$file_path"
        echo "   Created $file_path"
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

echo -e "${BLUE}🚀 Deploying Aletheia Contracts to Sui${NC}"
echo "========================================"

# Check if sui CLI is installed
if ! command -v sui &> /dev/null; then
    echo -e "${RED}❌ Error: sui CLI not found. Please install it first.${NC}"
    echo "Visit: https://docs.sui.io/build/install"
    exit 1
fi

# Check if jq is installed
if ! command -v jq &> /dev/null; then
    echo -e "${RED}❌ Error: jq not found. Please install it first.${NC}"
    echo "Install: brew install jq (macOS) or apt-get install jq (Linux)"
    exit 1
fi

# Build the contracts
echo ""
echo -e "${BLUE}📦 Building contracts...${NC}"
cd contracts
sui move build

if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Contract build failed!${NC}"
    exit 1
fi

# Deploy to network
echo ""
echo -e "${BLUE}🌐 Deploying to Sui...${NC}"
echo "This will use your active Sui address and gas coins."
echo ""

DEPLOY_OUTPUT=$(sui client publish --gas-budget 100000000 --json)

if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Deployment failed!${NC}"
    exit 1
fi

# Extract Package ID
PACKAGE_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "published") | .packageId')

if [ -z "$PACKAGE_ID" ] || [ "$PACKAGE_ID" = "null" ]; then
    echo -e "${RED}❌ Failed to extract Package ID from deployment output${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Package ID: $PACKAGE_ID${NC}"

# Extract CommentRegistry ID
COMMENT_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)CommentRegistry")) | .objectId' | head -1)
if [ -z "$COMMENT_REGISTRY_ID" ] || [ "$COMMENT_REGISTRY_ID" = "null" ]; then
    COMMENT_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)CommentRegistry")) | .objectId' | head -1)
fi

# Extract ProtocolTreasury ID
TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)ProtocolTreasury")) | .objectId' | head -1)
if [ -z "$TREASURY_ID" ] || [ "$TREASURY_ID" = "null" ]; then
    TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)ProtocolTreasury")) | .objectId' | head -1)
fi

# Extract MarketRegistry ID
MARKET_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)MarketRegistry")) | .objectId' | head -1)
if [ -z "$MARKET_REGISTRY_ID" ] || [ "$MARKET_REGISTRY_ID" = "null" ]; then
    MARKET_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)MarketRegistry")) | .objectId' | head -1)
fi

# Extract AdminRegistry ID
ADMIN_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)AdminRegistry")) | .objectId' | head -1)
if [ -z "$ADMIN_REGISTRY_ID" ] || [ "$ADMIN_REGISTRY_ID" = "null" ]; then
    ADMIN_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)AdminRegistry")) | .objectId' | head -1)
fi

# Extract OracleRegistry ID
ORACLE_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)OracleRegistry")) | .objectId' | head -1)
if [ -z "$ORACLE_REGISTRY_ID" ] || [ "$ORACLE_REGISTRY_ID" = "null" ]; then
    ORACLE_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)OracleRegistry")) | .objectId' | head -1)
fi

# Extract OracleCapability ID (owned object, not shared)
ORACLE_CAP_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)OracleCapability")) | .objectId' | head -1)

# Extract TreasuryAdminCap ID (owned object, not shared)
TREASURY_ADMIN_CAP_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)TreasuryAdminCap")) | .objectId' | head -1)

# Extract SealedProtocolTreasury ID (if exists)
SEALED_TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)SealedProtocolTreasury")) | .objectId' | head -1)
if [ -z "$SEALED_TREASURY_ID" ] || [ "$SEALED_TREASURY_ID" = "null" ]; then
    SEALED_TREASURY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)SealedProtocolTreasury")) | .objectId' | head -1)
fi

cd ..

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

echo ""
echo -e "${BLUE}🛠️  Updating environment files...${NC}"

# ===== Update Root .env =====
echo ""
echo -e "${YELLOW}📝 Root .env${NC}"
update_env_var ".env" "PACKAGE_ID" "$PACKAGE_ID"
update_env_var ".env" "SUI_NETWORK" "$SUI_NETWORK"
update_env_var ".env" "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var ".env" "WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
update_env_var ".env" "WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var ".env" "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var ".env" "TREASURY_ID" "$TREASURY_ID"
fi

if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var ".env" "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi

if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var ".env" "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi

if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var ".env" "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi

if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var ".env" "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi

if [ ! -z "$TREASURY_ADMIN_CAP_ID" ] && [ "$TREASURY_ADMIN_CAP_ID" != "null" ]; then
    update_env_var ".env" "TREASURY_ADMIN_CAP_ID" "$TREASURY_ADMIN_CAP_ID"
fi

update_env_var ".env" "SEALED_LMSR_PACKAGE_ID" "$PACKAGE_ID"
if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    update_env_var ".env" "SEALED_TREASURY_ID" "$SEALED_TREASURY_ID"
fi

# ===== Update Frontend .env.local =====
echo ""
echo -e "${YELLOW}📝 Frontend .env.local${NC}"
update_env_var "frontend/.env.local" "NEXT_PUBLIC_PACKAGE_ID" "$PACKAGE_ID"
update_env_var "frontend/.env.local" "NEXT_PUBLIC_SUI_NETWORK" "$SUI_NETWORK"
update_env_var "frontend/.env.local" "NEXT_PUBLIC_SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var "frontend/.env.local" "NEXT_PUBLIC_API_URL" "http://localhost:4001"
update_env_var "frontend/.env.local" "NEXT_PUBLIC_WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
update_env_var "frontend/.env.local" "NEXT_PUBLIC_WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_TREASURY_ID" "$TREASURY_ID"
fi

if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi

if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi

if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi

update_env_var "frontend/.env.local" "NEXT_PUBLIC_SEALED_LMSR_PACKAGE_ID" "$PACKAGE_ID"
if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    update_env_var "frontend/.env.local" "NEXT_PUBLIC_SEALED_TREASURY_ID" "$SEALED_TREASURY_ID"
fi

# ===== Update Backend .env =====
echo ""
echo -e "${YELLOW}📝 Backend .env${NC}"
update_env_var "backend/.env" "PACKAGE_ID" "$PACKAGE_ID"
update_env_var "backend/.env" "SEALED_LMSR_PACKAGE_ID" "$PACKAGE_ID"
update_env_var "backend/.env" "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var "backend/.env" "SUI_NETWORK" "$SUI_NETWORK"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var "backend/.env" "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var "backend/.env" "TREASURY_ID" "$TREASURY_ID"
fi

if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var "backend/.env" "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi

if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var "backend/.env" "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi

if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var "backend/.env" "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi

if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var "backend/.env" "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi

if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    update_env_var "backend/.env" "SEALED_TREASURY_ID" "$SEALED_TREASURY_ID"
fi

# ===== Update Oracle .env =====
echo ""
echo -e "${YELLOW}📝 Oracle .env${NC}"
update_env_var "oracle/.env" "PACKAGE_ID" "$PACKAGE_ID"
update_env_var "oracle/.env" "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var "oracle/.env" "SUI_NETWORK" "$SUI_NETWORK"

if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var "oracle/.env" "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi

if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var "oracle/.env" "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var "oracle/.env" "TREASURY_ID" "$TREASURY_ID"
fi

# ===== Summary =====
echo ""
echo -e "${GREEN}✅ Deployment successful!${NC}"
echo ""
echo -e "${BLUE}📝 Deployment Summary:${NC}"
echo "  Package ID: $PACKAGE_ID"
echo "  Network: $SUI_NETWORK"
echo "  RPC URL: $SUI_RPC_URL"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Comment Registry ID: $COMMENT_REGISTRY_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Comment Registry ID not found"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Treasury ID: $TREASURY_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Treasury ID not found"
fi

if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Market Registry ID: $MARKET_REGISTRY_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Market Registry ID not found"
fi

if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Admin Registry ID: $ADMIN_REGISTRY_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Admin Registry ID not found"
fi

if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Oracle Registry ID: $ORACLE_REGISTRY_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Oracle Registry ID not found"
fi

if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Oracle Capability ID: $ORACLE_CAP_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Oracle Capability ID not found"
fi

if [ ! -z "$TREASURY_ADMIN_CAP_ID" ] && [ "$TREASURY_ADMIN_CAP_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Treasury Admin Cap ID: $TREASURY_ADMIN_CAP_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Treasury Admin Cap ID not found"
fi

if [ ! -z "$SEALED_TREASURY_ID" ] && [ "$SEALED_TREASURY_ID" != "null" ]; then
    echo -e "  ${GREEN}✓${NC} Sealed Treasury ID: $SEALED_TREASURY_ID"
else
    echo -e "  ${YELLOW}⚠${NC}  Sealed Treasury ID not found (sealed_lmsr module may not have init)"
fi

echo ""
echo -e "${BLUE}🗂️  Environment files updated:${NC}"
echo "  • .env (root)"
echo "  • frontend/.env.local"
echo "  • backend/.env"
echo "  • oracle/.env"

echo ""
echo -e "${BLUE}🔍 View on Sui Explorer:${NC}"
echo "  Package: https://suiscan.xyz/$SUI_NETWORK/object/$PACKAGE_ID"

if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    echo "  Comment Registry: https://suiscan.xyz/$SUI_NETWORK/object/$COMMENT_REGISTRY_ID"
fi

if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    echo "  Treasury: https://suiscan.xyz/$SUI_NETWORK/object/$TREASURY_ID"
fi

if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    echo "  Market Registry: https://suiscan.xyz/$SUI_NETWORK/object/$MARKET_REGISTRY_ID"
fi

if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    echo "  Admin Registry: https://suiscan.xyz/$SUI_NETWORK/object/$ADMIN_REGISTRY_ID"
fi

if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    echo "  Oracle Registry: https://suiscan.xyz/$SUI_NETWORK/object/$ORACLE_REGISTRY_ID"
fi

echo ""
echo -e "${GREEN}✨ All done! You can now start your services.${NC}"






