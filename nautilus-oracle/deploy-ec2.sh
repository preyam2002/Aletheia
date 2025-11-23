#!/bin/bash
# Nautilus Oracle - Complete EC2 Deployment Script
# This script does everything: builds Docker image, builds EIF, and deploys enclave
# Prerequisites: Repository cloned, .env file configured

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Print header
echo -e "${BLUE}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   Nautilus Oracle - Complete EC2 Deployment                ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Step 1: Check prerequisites
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 1: Checking prerequisites${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

# Check if running on EC2 (optional check)
if ! curl -s --max-time 2 http://169.254.169.254/latest/meta-data/instance-id > /dev/null 2>&1; then
    echo -e "${YELLOW}⚠️  Warning: May not be running on EC2 (continuing anyway)${NC}"
fi

# Check for Docker
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Error: docker not found${NC}"
    echo "Install with: sudo yum install -y docker"
    echo "Then: sudo systemctl start docker && sudo usermod -aG docker $USER"
    exit 1
fi
echo -e "${GREEN}✓ Docker found${NC}"

# Check if user can run docker (without sudo)
if ! docker ps &> /dev/null; then
    echo -e "${YELLOW}⚠️  Warning: Cannot run docker without sudo${NC}"
    echo "You may need to run: sudo usermod -aG docker $USER && newgrp docker"
    echo "Or this script will use sudo for docker commands"
    USE_SUDO_DOCKER=true
else
    USE_SUDO_DOCKER=false
    echo -e "${GREEN}✓ Docker accessible${NC}"
fi

# Check for nitro-cli
if ! command -v nitro-cli &> /dev/null; then
    echo -e "${RED}❌ Error: nitro-cli not found${NC}"
    echo "Install with: sudo yum install -y aws-nitro-enclaves-cli"
    exit 1
fi
echo -e "${GREEN}✓ nitro-cli found${NC}"

# Check for jq
if ! command -v jq &> /dev/null; then
    echo -e "${RED}❌ Error: jq not found${NC}"
    echo "Install with: sudo yum install -y jq"
    exit 1
fi
echo -e "${GREEN}✓ jq found${NC}"

# Check for Rust (for building)
if ! command -v cargo &> /dev/null; then
    echo -e "${YELLOW}⚠️  Warning: Rust/cargo not found${NC}"
    echo "Rust is needed to build the binary. Installing..."
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    source "$HOME/.cargo/env"
    echo -e "${GREEN}✓ Rust installed${NC}"
else
    echo -e "${GREEN}✓ Rust found${NC}"
fi

# Step 2: Load environment variables
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 2: Loading environment variables${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ ! -f .env ]; then
    echo -e "${RED}❌ Error: .env file not found${NC}"
    echo ""
    echo "Please create .env file with required variables:"
    echo ""
    echo "  OPENAI_API_KEY=sk-proj-..."
    echo "  WALRUS_AGGREGATOR_URL=https://aggregator.walrus-testnet.walrus.space"
    echo "  SUI_RPC_URL=https://fullnode.testnet.sui.io:443"
    echo "  PACKAGE_ID=0x..."
    echo "  ORACLE_CAP_ID=0x..."
    echo ""
    exit 1
fi

# Load .env file
set -a
source .env
set +a

# Verify required variables
MISSING=0
[ -z "$OPENAI_API_KEY" ] && echo -e "${RED}❌ OPENAI_API_KEY not set${NC}" && MISSING=1
[ -z "$PACKAGE_ID" ] && echo -e "${RED}❌ PACKAGE_ID not set${NC}" && MISSING=1
[ -z "$ORACLE_CAP_ID" ] && echo -e "${RED}❌ ORACLE_CAP_ID not set${NC}" && MISSING=1

if [ $MISSING -eq 1 ]; then
    exit 1
fi

echo -e "${GREEN}✓ Environment variables loaded${NC}"
echo "  OPENAI_API_KEY: ${OPENAI_API_KEY:0:20}..."
echo "  PACKAGE_ID: $PACKAGE_ID"
echo "  ORACLE_CAP_ID: $ORACLE_CAP_ID"

# Step 3: Clean up old builds (optional)
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 3: Cleaning up old builds${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

# Stop existing enclaves
EXISTING=$(nitro-cli describe-enclaves 2>/dev/null | jq -r 'length' 2>/dev/null || echo "0")
if [ "$EXISTING" != "0" ] && [ "$EXISTING" != "null" ]; then
    echo "Found $EXISTING existing enclave(s), terminating..."
    sudo nitro-cli terminate-enclave --all 2>/dev/null || true
    sleep 2
    echo -e "${GREEN}✓ Existing enclaves terminated${NC}"
else
    echo -e "${GREEN}✓ No existing enclaves${NC}"
fi

# Remove old EIF if exists (optional - comment out if you want to keep it)
if [ -f oracle.eif ]; then
    echo "Removing old oracle.eif..."
    rm -f oracle.eif
    echo -e "${GREEN}✓ Old EIF removed${NC}"
fi

# Step 4: Build Docker image
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 4: Building Docker image${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

DOCKER_CMD="docker"
if [ "$USE_SUDO_DOCKER" = true ]; then
    DOCKER_CMD="sudo docker"
fi

echo "Building Docker image with environment variables..."
if $DOCKER_CMD build \
    --build-arg OPENAI_API_KEY="$OPENAI_API_KEY" \
    --build-arg WALRUS_AGGREGATOR_URL="${WALRUS_AGGREGATOR_URL:-https://aggregator.walrus-testnet.walrus.space}" \
    --build-arg SUI_RPC_URL="${SUI_RPC_URL:-https://fullnode.testnet.sui.io:443}" \
    --build-arg PACKAGE_ID="$PACKAGE_ID" \
    --build-arg ORACLE_CAP_ID="$ORACLE_CAP_ID" \
    -t nautilus-oracle:latest .; then
    echo -e "${GREEN}✓ Docker image built successfully${NC}"
else
    echo -e "${RED}❌ Docker build failed${NC}"
    exit 1
fi

# Step 5: Build EIF file
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 5: Building Nitro Enclave Image (EIF)${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo "This may take several minutes..."
echo ""

if sudo nitro-cli build-enclave \
    --docker-uri nautilus-oracle:latest \
    --output-file oracle.eif 2>&1 | tee build-output.txt; then
    echo ""
    echo -e "${GREEN}✓ EIF built successfully${NC}"
    
    # Extract and display PCR values
    if [ -f build-output.txt ]; then
        echo ""
        echo "PCR Values (for verification):"
        grep -E "PCR[0-9]" build-output.txt | head -5 || echo "PCR values not found in output"
    fi
else
    echo -e "${RED}❌ EIF build failed${NC}"
    exit 1
fi

# Verify EIF file exists
if [ ! -f oracle.eif ]; then
    echo -e "${RED}❌ Error: oracle.eif was not created${NC}"
    exit 1
fi

EIF_SIZE=$(stat -f%z oracle.eif 2>/dev/null || stat -c%s oracle.eif 2>/dev/null)
EIF_SIZE_MB=$((EIF_SIZE / 1024 / 1024))
echo -e "${GREEN}✓ EIF file created: ${EIF_SIZE_MB} MB${NC}"

# Step 6: Start the enclave
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 6: Starting enclave${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Starting enclave with:"
echo "  Memory: 2048 MB"
echo "  CPUs: 2"
echo "  CID: 16"
echo "  Debug mode: enabled"
echo ""

if sudo nitro-cli run-enclave \
    --eif-path oracle.eif \
    --memory 2048 \
    --cpu-count 2 \
    --enclave-cid 16 \
    --debug-mode; then
    echo -e "${GREEN}✓ Enclave start command executed${NC}"
else
    echo -e "${RED}❌ Failed to start enclave${NC}"
    echo "Check error logs:"
    sudo cat $(sudo ls -t /var/log/nitro_enclaves/err*.log 2>/dev/null | head -1) 2>/dev/null | tail -30 || echo "No error logs found"
    exit 1
fi

# Step 7: Wait and verify
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 7: Verifying enclave status${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Waiting for enclave to initialize..."
sleep 5

ENCLAVE_INFO=$(sudo nitro-cli describe-enclaves 2>/dev/null || echo "[]")
ENCLAVE_COUNT=$(echo "$ENCLAVE_INFO" | jq -r 'length' 2>/dev/null || echo "0")

if [ "$ENCLAVE_COUNT" = "0" ] || [ "$ENCLAVE_COUNT" = "null" ]; then
    echo -e "${RED}❌ Enclave failed to start${NC}"
    echo ""
    echo "Checking error logs..."
    sudo cat $(sudo ls -t /var/log/nitro_enclaves/err*.log 2>/dev/null | head -1) 2>/dev/null | tail -30 || echo "No error logs found"
    exit 1
fi

ENCLAVE_ID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveID' 2>/dev/null)
ENCLAVE_STATE=$(echo "$ENCLAVE_INFO" | jq -r '.[0].State' 2>/dev/null)
ENCLAVE_CID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveCID' 2>/dev/null)

if [ "$ENCLAVE_ID" = "null" ] || [ -z "$ENCLAVE_ID" ]; then
    echo -e "${RED}❌ Could not get enclave ID${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Enclave is running${NC}"
echo "  Enclave ID: $ENCLAVE_ID"
echo "  State: $ENCLAVE_STATE"
echo "  CID: $ENCLAVE_CID"

# Step 8: Check console logs
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 8: Checking enclave console logs${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Recent console output:"
echo "─────────────────────────────────────────────────────────"
CONSOLE_OUTPUT=$(sudo nitro-cli console --enclave-id "$ENCLAVE_ID" 2>&1 | head -40 || echo "No console output")
echo "$CONSOLE_OUTPUT"
echo "─────────────────────────────────────────────────────────"

# Check for success indicators
SUCCESS_INDICATORS=0
if echo "$CONSOLE_OUTPUT" | grep -q "Starting oracle server"; then
    echo -e "${GREEN}✓ Server startup detected${NC}"
    SUCCESS_INDICATORS=$((SUCCESS_INDICATORS + 1))
fi

if echo "$CONSOLE_OUTPUT" | grep -q "listening on"; then
    echo -e "${GREEN}✓ Server listening detected${NC}"
    SUCCESS_INDICATORS=$((SUCCESS_INDICATORS + 1))
fi

if echo "$CONSOLE_OUTPUT" | grep -q "Socat started"; then
    echo -e "${GREEN}✓ VSOCK forwarding detected${NC}"
    SUCCESS_INDICATORS=$((SUCCESS_INDICATORS + 1))
fi

# Step 9: VSOCK proxy setup instructions
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 9: VSOCK Proxy Setup${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "The enclave listens on VSOCK port 3000 (CID $ENCLAVE_CID)."
echo "To access it from the parent EC2 instance, set up a VSOCK proxy:"
echo ""

# Check for socat
if command -v socat &> /dev/null; then
    echo -e "${GREEN}✓ socat is available${NC}"
    echo ""
    echo "Run this command in a separate terminal to forward VSOCK to TCP:"
    echo -e "${CYAN}  sudo socat TCP-LISTEN:3001,reuseaddr,fork VSOCK-CONNECT:$ENCLAVE_CID:3000${NC}"
    echo ""
    echo "Then test with:"
    echo -e "${CYAN}  curl http://localhost:3001/health_check${NC}"
else
    echo -e "${YELLOW}⚠️  socat not found${NC}"
    echo "Install with: sudo yum install -y socat"
    echo "Then run: sudo socat TCP-LISTEN:3001,reuseaddr,fork VSOCK-CONNECT:$ENCLAVE_CID:3000"
fi

# Check for vsock-proxy
if command -v vsock-proxy &> /dev/null; then
    echo ""
    echo -e "${GREEN}✓ vsock-proxy is available${NC}"
    echo "Alternative: vsock-proxy 8000 $ENCLAVE_CID 3000"
fi

# Final status
echo -e "\n${GREEN}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   ✅ Deployment Complete!                                    ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo "Enclave Information:"
echo "─────────────────────────────────────────────────────────"
echo "  Enclave ID:    $ENCLAVE_ID"
echo "  Enclave CID:   $ENCLAVE_CID"
echo "  State:         $ENCLAVE_STATE"
echo "  Memory:        $(echo "$ENCLAVE_INFO" | jq -r '.[0].MemoryMiB' 2>/dev/null || echo 'N/A') MB"
echo "  CPUs:          $(echo "$ENCLAVE_INFO" | jq -r '.[0].NumberOfCPUs' 2>/dev/null || echo 'N/A')"
echo "  EIF Size:      ${EIF_SIZE_MB} MB"
echo "─────────────────────────────────────────────────────────"
echo ""
echo "Useful Commands:"
echo "  View logs:     sudo nitro-cli console --enclave-id $ENCLAVE_ID"
echo "  Stop enclave:  sudo nitro-cli terminate-enclave --all"
echo "  Check status:  sudo nitro-cli describe-enclaves"
echo "  View PCRs:     cat build-output.txt | grep PCR"
echo ""
echo "Next Steps:"
echo "  1. Set up VSOCK proxy (see instructions above)"
echo "  2. Test health endpoint: curl http://localhost:3001/health_check"
echo "  3. Monitor logs: sudo nitro-cli console --enclave-id $ENCLAVE_ID"
echo ""
