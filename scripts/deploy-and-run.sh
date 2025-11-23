#!/bin/bash

# Aletheia Complete Deployment and Run Script
# Deploys contracts, updates environment files, and starts all services

set -e

echo "🚀 Aletheia Complete Deployment & Run"
echo "====================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print status
print_status() {
    echo -e "${GREEN}✅${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠️${NC} $1"
}

print_error() {
    echo -e "${RED}❌${NC} $1"
}

print_info() {
    echo -e "${BLUE}ℹ️${NC} $1"
}

# Function to update or add env variable in a file
update_env_var() {
    local file=$1
    local key=$2
    local value=$3

    # Create file if it doesn't exist
    if [ ! -f "$file" ]; then
        touch "$file"
    fi

    # Escape special characters for sed replacement string
    # Escape backslashes first, then ampersands, then forward slashes (in case | is in value)
    local escaped_value=$(echo "$value" | sed 's/[&/\]/\\&/g')

    if grep -q "^${key}=" "$file" 2>/dev/null; then
        # Update existing variable
        if [[ "$OSTYPE" == "darwin"* ]]; then
            # macOS
            sed -i '' "s|^${key}=.*|${key}=${escaped_value}|" "$file"
        else
            # Linux
            sed -i "s|^${key}=.*|${key}=${escaped_value}|" "$file"
        fi
    else
        # Add new variable
        echo "${key}=${value}" >> "$file"
    fi
}

# Function to get value from env file
get_env_var() {
    local file=$1
    local key=$2
    
    if [ -f "$file" ]; then
        grep "^${key}=" "$file" 2>/dev/null | cut -d'=' -f2- | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' || echo ""
    else
        echo ""
    fi
}

# Function to cleanup background processes on exit
cleanup() {
    echo ""
    print_warning "Stopping all services..."
    if [ ! -z "$BACKEND_PID" ]; then
        kill -TERM $BACKEND_PID 2>/dev/null || true
    fi
    if [ ! -z "$ORACLE_PID" ]; then
        kill -TERM $ORACLE_PID 2>/dev/null || true
    fi
    if [ ! -z "$FRONTEND_PID" ]; then
        kill -TERM $FRONTEND_PID 2>/dev/null || true
    fi
    # Wait a moment for graceful shutdown
    sleep 1
    # Force kill any remaining processes
    if [ ! -z "$BACKEND_PID" ]; then
        kill -KILL $BACKEND_PID 2>/dev/null || true
    fi
    if [ ! -z "$ORACLE_PID" ]; then
        kill -KILL $ORACLE_PID 2>/dev/null || true
    fi
    if [ ! -z "$FRONTEND_PID" ]; then
        kill -KILL $FRONTEND_PID 2>/dev/null || true
    fi
    print_status "Services stopped"
}

# Set trap to cleanup on exit
trap cleanup EXIT INT TERM

# Step 1: Check prerequisites
echo "📋 Step 1: Checking prerequisites..."
echo ""

if ! command -v node &> /dev/null; then
    print_error "Node.js not found. Please install Node.js 18+"
    exit 1
fi
print_status "Node.js found: $(node --version)"

if ! command -v sui &> /dev/null; then
    print_error "Sui CLI not found. Please install Sui CLI"
    exit 1
fi
print_status "Sui CLI found: $(sui --version | head -1)"

if ! command -v jq &> /dev/null; then
    print_error "jq not found. Please install jq (brew install jq)"
    exit 1
fi
print_status "jq found"

echo ""

# Step 2: Detect network and build/deploy contracts
echo "📋 Step 2: Building and deploying contracts..."
echo ""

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

print_info "Detected network: $SUI_NETWORK"
print_info "RPC URL: $SUI_RPC_URL"
echo ""

print_info "Building contracts..."
cd contracts
sui move build

print_info "Deploying to Sui $SUI_NETWORK..."
print_warning "This will use your active Sui address and consume gas coins"
echo ""

# Check gas balance before deploying
print_info "Checking gas balance..."
ACTIVE_ADDRESS=$(sui client active-address 2>/dev/null || echo "")
if [ -z "$ACTIVE_ADDRESS" ]; then
    print_error "No active Sui address found. Please set one with: sui client switch --address <address>"
    exit 1
fi

# Get gas balance (disable exit on error for this check)
set +e
GAS_INFO=$(sui client gas 2>&1)
GAS_CHECK_EXIT=$?
set -e

if [ $GAS_CHECK_EXIT -ne 0 ]; then
    print_warning "Could not check gas balance (this is okay, will attempt deployment anyway)"
    print_info "Active address: $ACTIVE_ADDRESS"
else
    # Try to extract gas balance from output
    GAS_BALANCE=$(echo "$GAS_INFO" | grep -oE '[0-9]+' | head -1 || echo "0")
    if [ -z "$GAS_BALANCE" ] || [ "$GAS_BALANCE" = "0" ]; then
        print_warning "Gas balance appears to be low or zero"
        print_info "Active address: $ACTIVE_ADDRESS"
        print_info "You may need to fund your address if deployment fails"
    else
        print_status "Gas balance check passed"
        print_info "Active address: $ACTIVE_ADDRESS"
    fi
fi


# Check if manual values are set (skip deployment if so)
if [ ! -z "$PACKAGE_ID" ] && [ "$PACKAGE_ID" != "null" ]; then
    print_info "Using manually set deployment values (skipping publish)"
    print_info "Package ID: $PACKAGE_ID"
    
    # Try to read other IDs from root .env if not set as environment variables
    if [ -z "$COMMENT_REGISTRY_ID" ] || [ "$COMMENT_REGISTRY_ID" = "null" ]; then
        COMMENT_REGISTRY_ID=$(get_env_var .env "COMMENT_REGISTRY_ID")
    fi
    if [ -z "$TREASURY_ID" ] || [ "$TREASURY_ID" = "null" ]; then
        TREASURY_ID=$(get_env_var .env "TREASURY_ID")
    fi
    if [ -z "$ORACLE_CAP_ID" ] || [ "$ORACLE_CAP_ID" = "null" ]; then
        ORACLE_CAP_ID=$(get_env_var .env "ORACLE_CAP_ID")
    fi
    if [ -z "$ORACLE_REGISTRY_ID" ] || [ "$ORACLE_REGISTRY_ID" = "null" ]; then
        ORACLE_REGISTRY_ID=$(get_env_var .env "ORACLE_REGISTRY_ID")
    fi
    if [ -z "$ADMIN_REGISTRY_ID" ] || [ "$ADMIN_REGISTRY_ID" = "null" ]; then
        ADMIN_REGISTRY_ID=$(get_env_var .env "ADMIN_REGISTRY_ID")
    fi
    if [ -z "$MARKET_REGISTRY_ID" ] || [ "$MARKET_REGISTRY_ID" = "null" ]; then
        MARKET_REGISTRY_ID=$(get_env_var .env "MARKET_REGISTRY_ID")
    fi
    
    if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
        print_info "Oracle Cap ID: $ORACLE_CAP_ID"
    fi
    if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
        print_info "Comment Registry ID: $COMMENT_REGISTRY_ID"
    fi
    if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
        print_info "Treasury ID: $TREASURY_ID"
    fi
    if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
        print_info "Oracle Registry ID: $ORACLE_REGISTRY_ID"
    fi
    if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
        print_info "Admin Registry ID: $ADMIN_REGISTRY_ID"
    fi
    if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
        print_info "Market Registry ID: $MARKET_REGISTRY_ID"
    fi
else
    # Attempt deployment and capture both stdout and stderr
    # Temporarily disable exit on error to capture the output even if it fails
    print_info "Publishing package..."
    print_info "Command: sui client publish --gas-budget 2000000000 --json"
    print_info "Working directory: $(pwd)"
    set +e
    # Capture stderr separately for error messages, stdout for JSON
    # Note: sui client publish --json outputs JSON to stdout, but build messages go to stderr
    DEPLOY_OUTPUT=$(sui client publish --gas 0xdf85074eae3d3084e46c0984377a21cc36048772423c298ec05213c4a9f5d342 --gas-budget 1000000000 --json 2>/tmp/sui_deploy_stderr.txt)
    DEPLOY_EXIT_CODE=$?
    DEPLOY_STDERR=$(cat /tmp/sui_deploy_stderr.txt 2>/dev/null || echo "")
    set -e

    # Check if deployment failed
    if [ $DEPLOY_EXIT_CODE -ne 0 ]; then
        print_error "Deployment failed with exit code $DEPLOY_EXIT_CODE"
        echo ""
        echo "Full error output:"
        echo "=================="
        if [ ! -z "$DEPLOY_STDERR" ]; then
            echo "$DEPLOY_STDERR"
        else
            echo "(No error output captured)"
        fi
        echo ""
        
        # Also check stdout for errors (sometimes errors go to stdout)
        if [ ! -z "$DEPLOY_OUTPUT" ]; then
            echo "Command output:"
            echo "$DEPLOY_OUTPUT" | head -20
            echo ""
        fi
        
        # Check for specific error types
        if echo "$DEPLOY_STDERR" | grep -qi "InsufficientGas"; then
            print_error "Insufficient gas for deployment. Please fund your address: $ACTIVE_ADDRESS"
            if [ ! -z "$GAS_BALANCE" ] && [ "$GAS_BALANCE" != "0" ]; then
                print_info "Current gas balance: $GAS_BALANCE MIST"
            fi
            print_info "Required: ~200,000,000 MIST (0.2 SUI)"
            print_info "You can request testnet SUI from: https://discord.com/channels/916379725201563759/971488439931392130"
        elif echo "$DEPLOY_STDERR" | grep -qi "UserCancelled"; then
            print_error "Deployment was cancelled by user"
        elif echo "$DEPLOY_STDERR" | grep -qi "BuildError\|CompilationError\|SyntaxError"; then
            print_error "Contract compilation error. Please check the build output above."
        elif echo "$DEPLOY_STDERR" | grep -qi "DependencyError"; then
            print_error "Dependency error. Please check your Move.toml and dependencies."
        else
            print_error "Unknown deployment error. Full error output shown above."
            print_info "Common issues:"
            echo "  - Insufficient gas balance"
            echo "  - Network connectivity issues"
            echo "  - Contract compilation errors"
            echo "  - Missing dependencies"
        fi
        rm -f /tmp/sui_deploy_stderr.txt
        exit 1
    fi

    # Check if we got valid JSON output
    if [ -z "$DEPLOY_OUTPUT" ] || [ "$DEPLOY_OUTPUT" = "null" ]; then
        print_error "Deployment completed but no output received"
        echo "This might indicate a silent failure. Check the error output above."
        if [ ! -z "$DEPLOY_STDERR" ]; then
            echo "Stderr output:"
            echo "$DEPLOY_STDERR"
        fi
        rm -f /tmp/sui_deploy_stderr.txt
        exit 1
    fi

    # Clean up temp file
    rm -f /tmp/sui_deploy_stderr.txt

    # Validate JSON output before parsing
    if ! echo "$DEPLOY_OUTPUT" | jq empty 2>/dev/null; then
        print_error "Deployment output is not valid JSON"
        echo "Raw output (first 500 chars):"
        echo "$DEPLOY_OUTPUT" | head -c 500
        echo ""
        echo "This might indicate the deployment command failed silently."
        exit 1
    fi

    # Extract Package ID from JSON output (stdout only, stderr was captured separately)
    PACKAGE_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "published") | .packageId' 2>/dev/null)

    if [ -z "$PACKAGE_ID" ] || [ "$PACKAGE_ID" = "null" ]; then
        print_error "Failed to extract Package ID from deployment output"
        echo ""
        echo "This might mean:"
        echo "  - The package was not published successfully"
        echo "  - The JSON structure is different than expected"
        echo ""
        echo "Deployment output (first 1000 chars):"
        echo "$DEPLOY_OUTPUT" | head -c 1000
        echo ""
        echo ""
        echo "Full JSON structure:"
        echo "$DEPLOY_OUTPUT" | jq '.' 2>/dev/null | head -50 || echo "(Could not parse as JSON)"
        exit 1
    fi

    # Extract ORACLE_CAP_ID from deployment (after PACKAGE_ID is extracted)
    # ORACLE_CAP_ID should be the object ID (e.g., 0x9f4b69dd18c3e57f86690da7d9ac0eeadf5bb5420ffdb1c871928e2c0cddbfee)
    # OracleCapability is created in init() and transferred to the deployer
    ORACLE_TYPE="${PACKAGE_ID}::oracle::OracleCapability"
    
    # First, try exact type match in created objects
    ORACLE_CAP_ID=$(echo "$DEPLOY_OUTPUT" | jq -r --arg oracleType "$ORACLE_TYPE" '.objectChanges[]? | select(.type == "created") | select(.objectType == $oracleType) | .objectId' | head -1)

    # If not found, try case-insensitive match in created objects
    if [ -z "$ORACLE_CAP_ID" ] || [ "$ORACLE_CAP_ID" = "null" ]; then
        ORACLE_CAP_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[]? | select(.type == "created") | select(.objectType | test("(?i)OracleCapability")) | .objectId' | head -1)
    fi

    # If still not found, check effects.created array (alternative location)
    if [ -z "$ORACLE_CAP_ID" ] || [ "$ORACLE_CAP_ID" = "null" ]; then
        ORACLE_CAP_ID=$(echo "$DEPLOY_OUTPUT" | jq -r --arg oracleType "$ORACLE_TYPE" '.effects.created[]? | select(.owner.AddressOwner == "'"$ACTIVE_ADDRESS"'") | select(.reference.objectId) | .reference.objectId' | head -1)
    fi

    # If still not found, look for shared objects with OracleCapability type
    if [ -z "$ORACLE_CAP_ID" ] || [ "$ORACLE_CAP_ID" = "null" ]; then
        ORACLE_CAP_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[]? | select(.type == "shared") | select(.objectType | test("(?i)OracleCapability")) | .objectId' | head -1)
    fi

    # If still not found, list all created objects for manual identification
    if [ -z "$ORACLE_CAP_ID" ] || [ "$ORACLE_CAP_ID" = "null" ]; then
        CREATED_OBJECTS=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | "\(.objectId) (\(.objectType))"' 2>/dev/null || echo "")
        if [ ! -z "$CREATED_OBJECTS" ]; then
            print_info "Created objects (check for Oracle Capability):"
            echo "$CREATED_OBJECTS" | while read line; do
                echo "  - $line"
            done
        fi
    fi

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

    # Extract OracleRegistry ID (created as shared object by init function)
    ORACLE_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)OracleRegistry")) | .objectId' | head -1)

    # If not found, try looking in created objects
    if [ -z "$ORACLE_REGISTRY_ID" ] || [ "$ORACLE_REGISTRY_ID" = "null" ]; then
        ORACLE_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)OracleRegistry")) | .objectId' | head -1)
    fi

    # Extract AdminRegistry ID (created as shared object by init function)
    ADMIN_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)AdminRegistry")) | .objectId' | head -1)

    # If not found, try looking in created objects
    if [ -z "$ADMIN_REGISTRY_ID" ] || [ "$ADMIN_REGISTRY_ID" = "null" ]; then
        ADMIN_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)AdminRegistry")) | .objectId' | head -1)
    fi

    # Extract MarketRegistry ID (created as shared object by init function)
    MARKET_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "shared") | select(.objectType | test("(?i)MarketRegistry")) | .objectId' | head -1)

    # If not found, try looking in created objects
    if [ -z "$MARKET_REGISTRY_ID" ] || [ "$MARKET_REGISTRY_ID" = "null" ]; then
        MARKET_REGISTRY_ID=$(echo "$DEPLOY_OUTPUT" | jq -r '.objectChanges[] | select(.type == "created") | select(.objectType | test("(?i)MarketRegistry")) | .objectId' | head -1)
    fi
fi

cd ..
print_status "Contract deployed successfully!"
print_info "Package ID: $PACKAGE_ID"
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    print_info "Oracle Cap ID: $ORACLE_CAP_ID"
else
    print_warning "Oracle Cap ID not found in deployment - you may need to set it manually"
fi
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    print_info "Comment Registry ID: $COMMENT_REGISTRY_ID"
else
    print_warning "Comment Registry ID not found in deployment - you may need to set it manually"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    print_info "Treasury ID: $TREASURY_ID"
else
    print_warning "Treasury ID not found in deployment - you may need to set it manually"
fi
if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    print_info "Oracle Registry ID: $ORACLE_REGISTRY_ID"
else
    print_warning "Oracle Registry ID not found in deployment - you may need to set it manually"
fi
if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    print_info "Admin Registry ID: $ADMIN_REGISTRY_ID"
else
    print_warning "Admin Registry ID not found in deployment - you may need to set it manually"
fi
if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    print_info "Market Registry ID: $MARKET_REGISTRY_ID"
else
    print_warning "Market Registry ID not found in deployment - you may need to set it manually"
fi
echo ""

# Step 3: Update environment files
echo "📋 Step 3: Updating environment files..."
echo ""

# Update root .env
if [ ! -f .env ]; then
    touch .env
    echo "# Aletheia Root Configuration" >> .env
    print_status "Created root .env"
fi
update_env_var .env "PACKAGE_ID" "$PACKAGE_ID"
update_env_var .env "SUI_NETWORK" "$SUI_NETWORK"
update_env_var .env "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var .env "WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
update_env_var .env "WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var .env "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var .env "TREASURY_ID" "$TREASURY_ID"
fi
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var .env "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi
if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var .env "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi
if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var .env "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi
if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var .env "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi
print_status "Updated root .env with all deployment variables"

# Update backend/.env
if [ ! -f backend/.env ]; then
    touch backend/.env
    echo "# Backend API Configuration" >> backend/.env
    print_status "Created backend/.env"
fi

# Get existing values or use defaults
EXISTING_BACKEND_PORT=$(get_env_var backend/.env "PORT")
EXISTING_BACKEND_MONGODB=$(get_env_var backend/.env "MONGODB_URI")
BACKEND_PORT=${EXISTING_BACKEND_PORT:-"4001"}
BACKEND_MONGODB=${EXISTING_BACKEND_MONGODB:-"mongodb://localhost:27017/aletheia"}

update_env_var backend/.env "PORT" "$BACKEND_PORT"
update_env_var backend/.env "MONGODB_URI" "$BACKEND_MONGODB"
update_env_var backend/.env "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var backend/.env "PACKAGE_ID" "$PACKAGE_ID"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var backend/.env "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var backend/.env "TREASURY_ID" "$TREASURY_ID"
fi
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var backend/.env "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi
if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var backend/.env "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi
if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var backend/.env "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi
if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var backend/.env "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi
print_status "Updated backend/.env with all required variables"

# Update frontend/.env
if [ ! -f frontend/.env ]; then
    touch frontend/.env
    echo "# Frontend Configuration" >> frontend/.env
    print_status "Created frontend/.env"
fi

# Get existing values or use defaults
EXISTING_FRONTEND_API_URL=$(get_env_var frontend/.env "NEXT_PUBLIC_API_URL")
FRONTEND_API_URL=${EXISTING_FRONTEND_API_URL:-"http://localhost:${BACKEND_PORT}"}

update_env_var frontend/.env "NEXT_PUBLIC_PACKAGE_ID" "$PACKAGE_ID"
update_env_var frontend/.env "NEXT_PUBLIC_SUI_NETWORK" "$SUI_NETWORK"
update_env_var frontend/.env "NEXT_PUBLIC_SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var frontend/.env "NEXT_PUBLIC_API_URL" "$FRONTEND_API_URL"
update_env_var frontend/.env "NEXT_PUBLIC_WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
update_env_var frontend/.env "NEXT_PUBLIC_WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var frontend/.env "NEXT_PUBLIC_COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var frontend/.env "NEXT_PUBLIC_TREASURY_ID" "$TREASURY_ID"
fi
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var frontend/.env "NEXT_PUBLIC_ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi
if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var frontend/.env "NEXT_PUBLIC_ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi
if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var frontend/.env "NEXT_PUBLIC_ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi
if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var frontend/.env "NEXT_PUBLIC_MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi

# Try to derive ORACLE_ADDRESS from ORACLE_PRIVATE_KEY if available
ORACLE_PRIVATE_KEY=$(get_env_var oracle/.env "ORACLE_PRIVATE_KEY")
if [ ! -z "$ORACLE_PRIVATE_KEY" ]; then
    # Try multiple methods to extract address from private key
    ORACLE_ADDRESS=""
    
    # Method 1: Try sui keytool extract-address (if available)
    if command -v sui &> /dev/null; then
        ORACLE_ADDRESS=$(sui keytool extract-address "$ORACLE_PRIVATE_KEY" 2>/dev/null || echo "")
    fi
    
    # Method 2: If sui keytool doesn't work, try using Node.js to derive it
    if [ -z "$ORACLE_ADDRESS" ] && command -v node &> /dev/null; then
        ORACLE_ADDRESS=$(node -e "
            const { Ed25519Keypair } = require('@mysten/sui/keypairs/ed25519');
            try {
                const keypair = Ed25519Keypair.fromSecretKey('$ORACLE_PRIVATE_KEY');
                console.log(keypair.toSuiAddress());
            } catch(e) {
                process.exit(1);
            }
        " 2>/dev/null || echo "")
    fi
    
    if [ ! -z "$ORACLE_ADDRESS" ]; then
        update_env_var frontend/.env "NEXT_PUBLIC_ORACLE_ADDRESS" "$ORACLE_ADDRESS"
        print_info "Derived ORACLE_ADDRESS from private key: $ORACLE_ADDRESS"
    else
        print_warning "Could not derive ORACLE_ADDRESS from private key - you may need to set NEXT_PUBLIC_ORACLE_ADDRESS manually"
    fi
fi

print_status "Updated frontend/.env with all required variables"

# Update oracle/.env
if [ ! -f oracle/.env ]; then
    touch oracle/.env
    echo "# Oracle Configuration" >> oracle/.env
    print_status "Created oracle/.env"
fi

# Get existing values or use defaults
EXISTING_ORACLE_MONGODB=$(get_env_var oracle/.env "MONGODB_URI")
ORACLE_MONGODB=${EXISTING_ORACLE_MONGODB:-"mongodb://localhost:27017/aletheia"}

update_env_var oracle/.env "PACKAGE_ID" "$PACKAGE_ID"
update_env_var oracle/.env "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var oracle/.env "MONGODB_URI" "$ORACLE_MONGODB"
update_env_var oracle/.env "WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
update_env_var oracle/.env "WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"
update_env_var oracle/.env "BACKEND_URL" "http://localhost:${BACKEND_PORT}"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var oracle/.env "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var oracle/.env "TREASURY_ID" "$TREASURY_ID"
fi
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var oracle/.env "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi
if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var oracle/.env "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi
if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var oracle/.env "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi
if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var oracle/.env "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi
print_status "Updated oracle/.env with all required variables"

# Update e2e/.env
if [ ! -f e2e/.env ]; then
    touch e2e/.env
    echo "# E2E Test Configuration" >> e2e/.env
    print_status "Created e2e/.env"
fi

# Get existing test keys to preserve them (don't overwrite)
EXISTING_E2E_PRIVATE_KEY=$(get_env_var e2e/.env "SUI_TEST_PRIVATE_KEY")
EXISTING_E2E_PRIVATE_KEY_2=$(get_env_var e2e/.env "SUI_TEST_PRIVATE_KEY_2")
EXISTING_E2E_ADDRESS=$(get_env_var e2e/.env "SUI_TEST_ADDRESS")
EXISTING_E2E_BACKEND_URL=$(get_env_var e2e/.env "BACKEND_URL")
EXISTING_E2E_INDEXING_DELAY=$(get_env_var e2e/.env "INDEXING_DELAY_MS")

# Get backend URL and indexing delay (use existing or defaults)
E2E_BACKEND_URL=${EXISTING_E2E_BACKEND_URL:-"http://localhost:${BACKEND_PORT}"}
E2E_INDEXING_DELAY=${EXISTING_E2E_INDEXING_DELAY:-"8000"}

# Update deployment-related variables
update_env_var e2e/.env "SUI_NETWORK" "$SUI_NETWORK"
update_env_var e2e/.env "SUI_RPC_URL" "$SUI_RPC_URL"
update_env_var e2e/.env "PACKAGE_ID" "$PACKAGE_ID"
update_env_var e2e/.env "BACKEND_URL" "$E2E_BACKEND_URL"
update_env_var e2e/.env "INDEXING_DELAY_MS" "$E2E_INDEXING_DELAY"
if [ ! -z "$COMMENT_REGISTRY_ID" ] && [ "$COMMENT_REGISTRY_ID" != "null" ]; then
    update_env_var e2e/.env "COMMENT_REGISTRY_ID" "$COMMENT_REGISTRY_ID"
fi
if [ ! -z "$TREASURY_ID" ] && [ "$TREASURY_ID" != "null" ]; then
    update_env_var e2e/.env "TREASURY_ID" "$TREASURY_ID"
fi
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    update_env_var e2e/.env "ORACLE_CAP_ID" "$ORACLE_CAP_ID"
fi
if [ ! -z "$ORACLE_REGISTRY_ID" ] && [ "$ORACLE_REGISTRY_ID" != "null" ]; then
    update_env_var e2e/.env "ORACLE_REGISTRY_ID" "$ORACLE_REGISTRY_ID"
fi
if [ ! -z "$ADMIN_REGISTRY_ID" ] && [ "$ADMIN_REGISTRY_ID" != "null" ]; then
    update_env_var e2e/.env "ADMIN_REGISTRY_ID" "$ADMIN_REGISTRY_ID"
fi
if [ ! -z "$MARKET_REGISTRY_ID" ] && [ "$MARKET_REGISTRY_ID" != "null" ]; then
    update_env_var e2e/.env "MARKET_REGISTRY_ID" "$MARKET_REGISTRY_ID"
fi
update_env_var e2e/.env "WALRUS_PUBLISHER" "$WALRUS_PUBLISHER"
update_env_var e2e/.env "WALRUS_PUBLISHER_URL" "$WALRUS_PUBLISHER"
update_env_var e2e/.env "WALRUS_AGGREGATOR" "$WALRUS_AGGREGATOR"

# Preserve existing test keys (only update if they already exist in the file)
# This ensures we don't overwrite user-configured test keys
if [ ! -z "$EXISTING_E2E_PRIVATE_KEY" ]; then
    update_env_var e2e/.env "SUI_TEST_PRIVATE_KEY" "$EXISTING_E2E_PRIVATE_KEY"
fi
if [ ! -z "$EXISTING_E2E_PRIVATE_KEY_2" ]; then
    update_env_var e2e/.env "SUI_TEST_PRIVATE_KEY_2" "$EXISTING_E2E_PRIVATE_KEY_2"
fi
if [ ! -z "$EXISTING_E2E_ADDRESS" ]; then
    update_env_var e2e/.env "SUI_TEST_ADDRESS" "$EXISTING_E2E_ADDRESS"
fi

print_status "Updated e2e/.env with all required variables"

echo ""

# Step 4: Install dependencies
echo "📋 Step 4: Installing dependencies..."
echo ""

if [ ! -d backend/node_modules ]; then
    print_info "Installing backend dependencies..."
    cd backend && npm install && cd ..
    print_status "Backend dependencies installed"
else
    print_status "Backend dependencies already installed"
fi

if [ ! -d oracle/node_modules ]; then
    print_info "Installing oracle dependencies..."
    cd oracle && npm install && cd ..
    print_status "Oracle dependencies installed"
else
    print_status "Oracle dependencies already installed"
fi

if [ ! -d frontend/node_modules ]; then
    print_info "Installing frontend dependencies..."
    cd frontend && npm install && cd ..
    print_status "Frontend dependencies installed"
else
    print_status "Frontend dependencies already installed"
fi

echo ""

# Step 5: Build services
echo "📋 Step 5: Building services..."
echo ""

if [ ! -d backend/dist ]; then
    print_info "Building backend..."
    cd backend && npm run build && cd ..
    print_status "Backend built"
else
    print_status "Backend already built"
fi

if [ ! -d oracle/dist ]; then
    print_info "Building oracle..."
    cd oracle && npm run build && cd ..
    print_status "Oracle built"
else
    print_status "Oracle already built"
fi

echo ""

# Step 6: Check MongoDB
echo "📋 Step 6: Checking MongoDB..."
echo ""

MONGODB_RUNNING=false

# Check if MongoDB is running locally
if pgrep -x "mongod" > /dev/null; then
    print_status "MongoDB process is running"
    MONGODB_RUNNING=true
else
    print_warning "MongoDB is not running"
    echo ""
    echo "Options to start MongoDB:"
    echo "  1. Local: mongod --dbpath /data/db"
    echo "  2. MongoDB Atlas: Update MONGODB_URI in backend/.env"
    echo ""
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

echo ""

# Step 7: Check required environment variables for oracle
echo "📋 Step 7: Checking oracle environment variables..."
echo ""

ORACLE_ENABLED=true
MISSING_VARS=()

if [ ! -f oracle/.env ]; then
    MISSING_VARS+=("oracle/.env file")
else
    if ! grep -q "ORACLE_PRIVATE_KEY=" oracle/.env 2>/dev/null || [ -z "$(grep ORACLE_PRIVATE_KEY oracle/.env | cut -d'=' -f2)" ]; then
        MISSING_VARS+=("ORACLE_PRIVATE_KEY in oracle/.env")
    fi

    if ! grep -q "OPENAI_API_KEY=" oracle/.env 2>/dev/null || [ -z "$(grep OPENAI_API_KEY oracle/.env | cut -d'=' -f2)" ]; then
        print_warning "OPENAI_API_KEY not set in oracle/.env - Oracle service will be disabled"
        ORACLE_ENABLED=false
    fi
fi

if [ ${#MISSING_VARS[@]} -gt 0 ]; then
    print_error "Missing required environment variables:"
    for var in "${MISSING_VARS[@]}"; do
        echo "  - $var"
    done
    echo ""
    echo "Please configure these before starting services."
    echo ""
    echo "To generate oracle key:"
    echo "  sui client new-address ed25519"
    echo "  sui keytool export <oracle-address>"
    echo ""
    exit 1
fi

if [ "$ORACLE_ENABLED" = true ]; then
    print_status "All oracle environment variables are set"
else
    print_warning "Oracle service will be disabled (missing OPENAI_API_KEY)"
fi
echo ""

# Step 8: Start all services
echo "📋 Step 8: Starting all services..."
echo ""

# Get the actual backend port from env file
ACTUAL_BACKEND_PORT=$(get_env_var backend/.env "PORT")
ACTUAL_BACKEND_PORT=${ACTUAL_BACKEND_PORT:-"4001"}

print_info "Starting backend service..."
cd backend
npm run dev &
BACKEND_PID=$!
cd ..
print_status "Backend started (PID: $BACKEND_PID, Port: $ACTUAL_BACKEND_PORT)"

sleep 2

if [ "$ORACLE_ENABLED" = true ]; then
    print_info "Starting oracle service..."
    cd oracle
    npm run start &
    ORACLE_PID=$!
    cd ..
    print_status "Oracle started (PID: $ORACLE_PID)"
else
    print_warning "Oracle service disabled (missing OPENAI_API_KEY)"
fi

sleep 2

print_info "Starting frontend service..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..
print_status "Frontend started (PID: $FRONTEND_PID, Port: 3000)"

echo ""
echo "🎉 Services started successfully!"
echo ""
echo "📊 Service Status:"
echo "  ✅ Backend API:    http://localhost:${ACTUAL_BACKEND_PORT}"
if [ "$ORACLE_ENABLED" = true ]; then
    echo "  ✅ Oracle Service: Running"
else
    echo "  ⚠️  Oracle Service: Disabled (add OPENAI_API_KEY to enable)"
fi
echo "  ✅ Frontend:       http://localhost:3000"
echo ""
echo "📝 Package Information:"
echo "  📦 Package ID: $PACKAGE_ID"
echo "  🌐 Network: $SUI_NETWORK"
if [ ! -z "$ORACLE_CAP_ID" ] && [ "$ORACLE_CAP_ID" != "null" ]; then
    echo "  🔑 Oracle Cap ID: $ORACLE_CAP_ID"
fi
echo "  🔍 SuiScan: https://suiscan.xyz/${SUI_NETWORK}/object/$PACKAGE_ID"
echo ""
echo "⚠️  Press Ctrl+C to stop all services"
echo ""

# Wait for all background processes
wait
