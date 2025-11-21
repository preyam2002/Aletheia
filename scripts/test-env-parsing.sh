#!/bin/bash

# Test script to validate environment variable parsing from deployment output
# This simulates the parsing logic from deploy-and-run.sh

set -e

echo "🧪 Testing Environment Variable Parsing"
echo "======================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_status() {
    echo -e "${GREEN}✅${NC} $1"
}

print_error() {
    echo -e "${RED}❌${NC} $1"
}

print_info() {
    echo -e "${BLUE}ℹ️${NC} $1"
}

# Check if jq is installed
if ! command -v jq &> /dev/null; then
    print_error "jq is required for this test. Please install it: brew install jq"
    exit 1
fi

# Create test deployment JSON output for parsing validation
# This simulates what `sui client publish --json` would return
# Note: This is test data for validating the parsing logic, not production mocks
TEST_DEPLOY_OUTPUT='{
  "objectChanges": [
    {
      "type": "published",
      "packageId": "0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882"
    },
    {
      "type": "created",
      "objectId": "0xcdf3d35e7a0aec3af953b0a458caa0c1986171d22d512c377f256d0f2dadf826",
      "objectType": "0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882::oracle::OracleCapability",
      "owner": {
        "AddressOwner": "0x89c2be87d2a3db2ad43f13a5b989868529c43f5d43ddad6ece3089f17df5338a"
      }
    },
    {
      "type": "shared",
      "objectId": "0x371acd133d60e6ffbb4e8bd476beb2f834d66d44bb428ef7bbf1634fe16313c5",
      "objectType": "0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882::protocol_treasury::ProtocolTreasury"
    },
    {
      "type": "shared",
      "objectId": "0x40821dfa4fcb0615318692714c5cb5783c72257edd56e6d7f7d977baf1443f7d",
      "objectType": "0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882::admin::AdminRegistry"
    },
    {
      "type": "shared",
      "objectId": "0xbc6bf46a1c0e51a9a6da4774b7508c878b7bb7d7bff212c38edd269d6b8f019b",
      "objectType": "0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882::registry::MarketRegistry"
    },
    {
      "type": "shared",
      "objectId": "0xf9614a61a85623fdcb483435de97fd83a059e3e40e23321eeb591a9057fec1b9",
      "objectType": "0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882::oracle_reputation::OracleRegistry"
    }
  ]
}'

print_info "Testing JSON parsing with test deployment output..."
echo ""

# Test Package ID extraction
PACKAGE_ID=$(echo "$TEST_DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "published") | .packageId' 2>/dev/null)
EXPECTED_PACKAGE_ID="0xc8279c2c131676881e7c6159a45cc19ca90425d7c62b45d8351c206381c36882"

if [ "$PACKAGE_ID" = "$EXPECTED_PACKAGE_ID" ]; then
    print_status "Package ID extraction: PASSED ($PACKAGE_ID)"
else
    print_error "Package ID extraction: FAILED (expected $EXPECTED_PACKAGE_ID, got $PACKAGE_ID)"
    exit 1
fi

# Test Oracle Cap ID extraction
ORACLE_TYPE="${PACKAGE_ID}::oracle::OracleCapability"
ORACLE_CAP_ID=$(echo "$TEST_DEPLOY_OUTPUT" | jq -r --arg oracleType "$ORACLE_TYPE" '.objectChanges[]? | select(.type == "created") | select(.objectType == $oracleType) | .objectId' | head -1)
EXPECTED_ORACLE_CAP_ID="0xcdf3d35e7a0aec3af953b0a458caa0c1986171d22d512c377f256d0f2dadf826"

if [ "$ORACLE_CAP_ID" = "$EXPECTED_ORACLE_CAP_ID" ]; then
    print_status "Oracle Cap ID extraction: PASSED ($ORACLE_CAP_ID)"
else
    print_error "Oracle Cap ID extraction: FAILED (expected $EXPECTED_ORACLE_CAP_ID, got $ORACLE_CAP_ID)"
    exit 1
fi

# Test Treasury ID extraction
TREASURY_ID=$(echo "$TEST_DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)ProtocolTreasury")) | .objectId' | head -1)
EXPECTED_TREASURY_ID="0x371acd133d60e6ffbb4e8bd476beb2f834d66d44bb428ef7bbf1634fe16313c5"

if [ "$TREASURY_ID" = "$EXPECTED_TREASURY_ID" ]; then
    print_status "Treasury ID extraction: PASSED ($TREASURY_ID)"
else
    print_error "Treasury ID extraction: FAILED (expected $EXPECTED_TREASURY_ID, got $TREASURY_ID)"
    exit 1
fi

# Test Admin Registry ID extraction
ADMIN_REGISTRY_ID=$(echo "$TEST_DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)AdminRegistry")) | .objectId' | head -1)
EXPECTED_ADMIN_REGISTRY_ID="0x40821dfa4fcb0615318692714c5cb5783c72257edd56e6d7f7d977baf1443f7d"

if [ "$ADMIN_REGISTRY_ID" = "$EXPECTED_ADMIN_REGISTRY_ID" ]; then
    print_status "Admin Registry ID extraction: PASSED ($ADMIN_REGISTRY_ID)"
else
    print_error "Admin Registry ID extraction: FAILED (expected $EXPECTED_ADMIN_REGISTRY_ID, got $ADMIN_REGISTRY_ID)"
    exit 1
fi

# Test Market Registry ID extraction
MARKET_REGISTRY_ID=$(echo "$TEST_DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)MarketRegistry")) | .objectId' | head -1)
EXPECTED_MARKET_REGISTRY_ID="0xbc6bf46a1c0e51a9a6da4774b7508c878b7bb7d7bff212c38edd269d6b8f019b"

if [ "$MARKET_REGISTRY_ID" = "$EXPECTED_MARKET_REGISTRY_ID" ]; then
    print_status "Market Registry ID extraction: PASSED ($MARKET_REGISTRY_ID)"
else
    print_error "Market Registry ID extraction: FAILED (expected $EXPECTED_MARKET_REGISTRY_ID, got $MARKET_REGISTRY_ID)"
    exit 1
fi

# Test Oracle Registry ID extraction
ORACLE_REGISTRY_ID=$(echo "$TEST_DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)OracleRegistry")) | .objectId' | head -1)
EXPECTED_ORACLE_REGISTRY_ID="0xf9614a61a85623fdcb483435de97fd83a059e3e40e23321eeb591a9057fec1b9"

if [ "$ORACLE_REGISTRY_ID" = "$EXPECTED_ORACLE_REGISTRY_ID" ]; then
    print_status "Oracle Registry ID extraction: PASSED ($ORACLE_REGISTRY_ID)"
else
    print_error "Oracle Registry ID extraction: FAILED (expected $EXPECTED_ORACLE_REGISTRY_ID, got $ORACLE_REGISTRY_ID)"
    exit 1
fi

echo ""
print_info "Testing environment variable file updates..."
echo ""

# Create a temporary test directory
TEST_DIR=$(mktemp -d)
TEST_ENV_FILE="$TEST_DIR/.env.test"

# Function to update or add env variable (same as in deploy-and-run.sh)
update_env_var() {
    local file=$1
    local key=$2
    local value=$3

    if [ ! -f "$file" ]; then
        touch "$file"
    fi

    local escaped_value=$(echo "$value" | sed 's/[&/\]/\\&/g')

    if grep -q "^${key}=" "$file" 2>/dev/null; then
        if [[ "$OSTYPE" == "darwin"* ]]; then
            sed -i '' "s|^${key}=.*|${key}=${escaped_value}|" "$file"
        else
            sed -i "s|^${key}=.*|${key}=${escaped_value}|" "$file"
        fi
    else
        echo "${key}=${value}" >> "$file"
    fi
}

# Test updating environment variables
update_env_var "$TEST_ENV_FILE" "PACKAGE_ID" "$PACKAGE_ID"
update_env_var "$TEST_ENV_FILE" "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
update_env_var "$TEST_ENV_FILE" "TREASURY_ID" "$TREASURY_ID"
update_env_var "$TEST_ENV_FILE" "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
update_env_var "$TEST_ENV_FILE" "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
update_env_var "$TEST_ENV_FILE" "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"

# Test updating a variable (should update, not duplicate)
update_env_var "$TEST_ENV_FILE" "PACKAGE_ID" "0xupdated"

# Verify all variables are set correctly
if grep -q "^PACKAGE_ID=0xupdated$" "$TEST_ENV_FILE"; then
    print_status "Environment variable update: PASSED"
else
    print_error "Environment variable update: FAILED"
    echo "File contents:"
    cat "$TEST_ENV_FILE"
    exit 1
fi

# Test frontend variable prefix (using .env, not .env.local)
FRONTEND_ENV_FILE="$TEST_DIR/frontend.env.test"
update_env_var "$FRONTEND_ENV_FILE" "NEXT_PUBLIC_PACKAGE_ID" "$PACKAGE_ID"
update_env_var "$FRONTEND_ENV_FILE" "NEXT_PUBLIC_ORACLE_CAP_ID" "$ORACLE_CAP_ID"
update_env_var "$FRONTEND_ENV_FILE" "NEXT_PUBLIC_TREASURY_ID" "$TREASURY_ID"
update_env_var "$FRONTEND_ENV_FILE" "NEXT_PUBLIC_ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
update_env_var "$FRONTEND_ENV_FILE" "NEXT_PUBLIC_MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
update_env_var "$FRONTEND_ENV_FILE" "NEXT_PUBLIC_ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"

# Verify all frontend variables have NEXT_PUBLIC_ prefix
MISSING_PREFIX=0
for var in PACKAGE_ID ORACLE_CAP_ID TREASURY_ID ADMIN_REGISTRY_ID MARKET_REGISTRY_ID ORACLE_REGISTRY_ID; do
    if ! grep -q "^NEXT_PUBLIC_${var}=" "$FRONTEND_ENV_FILE"; then
        print_error "Frontend variable missing NEXT_PUBLIC_ prefix: $var"
        MISSING_PREFIX=1
    fi
done

if [ $MISSING_PREFIX -eq 0 ]; then
    print_status "Frontend variable prefix check: PASSED (all variables have NEXT_PUBLIC_ prefix)"
else
    print_error "Frontend variable prefix check: FAILED"
    echo "File contents:"
    cat "$FRONTEND_ENV_FILE"
    exit 1
fi

# Cleanup
rm -rf "$TEST_DIR"

echo ""
print_status "All tests passed! ✅"
echo ""
print_info "Summary:"
echo "  ✅ Package ID extraction"
echo "  ✅ Oracle Cap ID extraction"
echo "  ✅ Treasury ID extraction"
echo "  ✅ Admin Registry ID extraction"
echo "  ✅ Market Registry ID extraction"
echo "  ✅ Oracle Registry ID extraction"
echo "  ✅ Environment variable file updates"
echo "  ✅ Frontend variables have NEXT_PUBLIC_ prefix"
echo ""

