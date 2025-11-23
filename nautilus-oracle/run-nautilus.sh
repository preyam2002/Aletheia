#!/bin/bash
# Nautilus Oracle Startup Script
# This script starts the Nautilus Oracle enclave and proxy service

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Starting Nautilus Oracle${NC}"
echo "================================"

# Load environment variables
if [ ! -f .env ]; then
    echo -e "${RED}❌ Error: .env file not found${NC}"
    echo ""
    echo "Please create .env file with required variables:"
    echo ""
    echo "Create the file:"
    echo "  nano .env"
    echo ""
    echo "Add these variables:"
    echo "  OPENAI_API_KEY=sk-proj-..."
    echo "  WALRUS_AGGREGATOR_URL=https://aggregator.walrus-testnet.walrus.space"
    echo "  SUI_RPC_URL=https://fullnode.testnet.sui.io:443"
    echo "  PACKAGE_ID=0x..."
    echo "  ORACLE_CAP_ID=0x..."
    echo ""
    echo "Or copy from example:"
    echo "  cp .env.example .env"
    echo "  nano .env  # Edit with your values"
    exit 1
fi

# Load .env file (works with both sh and bash)
if [ -f .env ]; then
    # Use . instead of source for sh compatibility
    . .env
fi

# Verify required variables
MISSING=0
[ -z "$OPENAI_API_KEY" ] && echo -e "${RED}❌ OPENAI_API_KEY not set${NC}" && MISSING=1
[ -z "$PACKAGE_ID" ] && echo -e "${RED}❌ PACKAGE_ID not set${NC}" && MISSING=1
[ -z "$ORACLE_CAP_ID" ] && echo -e "${RED}❌ ORACLE_CAP_ID not set${NC}" && MISSING=1

if [ $MISSING -eq 1 ]; then
    exit 1
fi

# Step 1: Stop any existing enclaves
echo -e "\n${YELLOW}📋 Step 1: Cleaning up existing enclaves${NC}"
nitro-cli terminate-enclave --all 2>/dev/null || true
sleep 2

# Step 2: Check if EIF file exists
echo -e "\n${YELLOW}📋 Step 2: Checking enclave image${NC}"
if [ ! -f oracle.eif ]; then
    echo -e "${RED}❌ oracle.eif not found${NC}"
    echo "Please build the enclave first:"
    echo "  make build-enclave"
    exit 1
fi
echo -e "${GREEN}✓ Enclave image found${NC}"

# Step 3: Start the enclave
echo -e "\n${YELLOW}📋 Step 3: Starting enclave${NC}"
make run-enclave

# Wait for enclave to start
sleep 3

# Check if enclave is running
ENCLAVE_ID=$(nitro-cli describe-enclaves | jq -r '.[0].EnclaveID' 2>/dev/null)
if [ "$ENCLAVE_ID" = "null" ] || [ -z "$ENCLAVE_ID" ]; then
    echo -e "${RED}❌ Enclave failed to start${NC}"
    echo "Check error logs:"
    sudo cat $(sudo ls -t /var/log/nitro_enclaves/err*.log | head -1) 2>/dev/null | head -20
    exit 1
fi

echo -e "${GREEN}✓ Enclave started: $ENCLAVE_ID${NC}"

# Step 4: Wait for enclave to be ready
echo -e "\n${YELLOW}📋 Step 4: Waiting for enclave to be ready${NC}"
sleep 5

# Step 5: Check enclave console for startup messages
echo -e "\n${YELLOW}📋 Step 5: Checking enclave logs${NC}"
nitro-cli console --enclave-id $ENCLAVE_ID 2>&1 | head -20 || true

# Step 6: Test connections
echo -e "\n${YELLOW}📋 Step 6: Testing connections${NC}"

# Test socat bridge
if curl -s http://localhost:3001/health_check > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Socat bridge working${NC}"
else
    echo -e "${YELLOW}⚠ Socat bridge not responding (may need to start socat service)${NC}"
fi

# Test proxy
if curl -s http://localhost:8080/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Proxy service working${NC}"
    curl -s http://localhost:8080/health | jq . 2>/dev/null || curl -s http://localhost:8080/health
else
    echo -e "${YELLOW}⚠ Proxy service not responding (may need to start proxy service)${NC}"
fi

# Step 7: Show status
echo -e "\n${GREEN}✅ Nautilus Oracle Status${NC}"
echo "================================"
ENCLAVE_INFO=$(nitro-cli describe-enclaves 2>/dev/null)
if [ -n "$ENCLAVE_INFO" ] && [ "$ENCLAVE_INFO" != "[]" ]; then
    echo "Enclave ID: $(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveID' 2>/dev/null || echo 'N/A')"
    echo "Enclave CID: $(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveCID' 2>/dev/null || echo 'N/A')"
    echo "Status: $(echo "$ENCLAVE_INFO" | jq -r '.[0].State' 2>/dev/null || echo 'N/A')"
    echo "Memory: $(echo "$ENCLAVE_INFO" | jq -r '.[0].MemoryMiB' 2>/dev/null || echo 'N/A') MB"
    echo "CPUs: $(echo "$ENCLAVE_INFO" | jq -r '.[0].NumberOfCPUs' 2>/dev/null || echo 'N/A')"
else
    echo -e "${RED}⚠ Enclave is not running${NC}"
fi

echo ""
echo "Useful commands:"
echo "  View logs:    nitro-cli console --enclave-id \$ENCLAVE_ID"
echo "  Stop enclave: nitro-cli terminate-enclave --all"
echo "  Check status: nitro-cli describe-enclaves"
echo ""

