#!/bin/bash
# Interactive Verification Checklist for Nautilus Oracle Setup
# Run this script to check everything step by step

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${BLUE}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   Nautilus Oracle - Verification Checklist                  ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo "This script will check each component step by step."
echo "Press Enter to continue after each check, or Ctrl+C to exit."
echo ""

# Function to wait for user
wait_for_user() {
    echo ""
    read -p "Press Enter to continue to next check..."
    echo ""
}

# Function to check status
check_status() {
    local name=$1
    local command=$2
    local fix_instructions=$3
    
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${YELLOW}Checking: $name${NC}"
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    
    if eval "$command" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ PASS: $name${NC}"
        return 0
    else
        echo -e "${RED}✗ FAIL: $name${NC}"
        if [ -n "$fix_instructions" ]; then
            echo -e "${YELLOW}Fix: $fix_instructions${NC}"
        fi
        return 1
    fi
}

# ============================================================================
# CHECK 1: Enclave is running
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 1: Is the enclave running?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

ENCLAVE_INFO=$(sudo nitro-cli describe-enclaves 2>/dev/null || echo "[]")
ENCLAVE_COUNT=$(echo "$ENCLAVE_INFO" | jq -r 'length' 2>/dev/null || echo "0")

if [ "$ENCLAVE_COUNT" != "0" ] && [ "$ENCLAVE_COUNT" != "null" ]; then
    ENCLAVE_ID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveID' 2>/dev/null)
    ENCLAVE_CID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveCID' 2>/dev/null)
    ENCLAVE_STATE=$(echo "$ENCLAVE_INFO" | jq -r '.[0].State' 2>/dev/null)
    
    echo -e "${GREEN}✓ PASS: Enclave is running${NC}"
    echo "  Enclave ID: $ENCLAVE_ID"
    echo "  Enclave CID: $ENCLAVE_CID"
    echo "  State: $ENCLAVE_STATE"
else
    echo -e "${RED}✗ FAIL: No enclave is running${NC}"
    echo -e "${YELLOW}Fix: Run ./deploy-ec2.sh to start the enclave${NC}"
    exit 1
fi

wait_for_user

# ============================================================================
# CHECK 2: Enclave console logs show server is running
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 2: Is the server running inside the enclave?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Checking recent console logs..."
CONSOLE_OUTPUT=$(sudo nitro-cli console --enclave-id "$ENCLAVE_ID" 2>&1 | tail -20 || echo "")

if echo "$CONSOLE_OUTPUT" | grep -q "listening on"; then
    echo -e "${GREEN}✓ PASS: Server is listening${NC}"
    echo "$CONSOLE_OUTPUT" | grep "listening on" | head -1
elif echo "$CONSOLE_OUTPUT" | grep -q "Starting oracle server"; then
    echo -e "${YELLOW}⚠️  Server starting (may need a moment)${NC}"
    echo "$CONSOLE_OUTPUT" | tail -5
else
    echo -e "${RED}✗ FAIL: Server not detected in logs${NC}"
    echo "Recent logs:"
    echo "$CONSOLE_OUTPUT" | tail -10
    echo -e "${YELLOW}Fix: Check enclave logs for errors${NC}"
fi

wait_for_user

# ============================================================================
# CHECK 3: VSOCK proxy is running
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 3: Is VSOCK proxy (socat) running?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if sudo systemctl is-active --quiet nautilus-socat-bridge 2>/dev/null; then
    echo -e "${GREEN}✓ PASS: VSOCK proxy service is running${NC}"
    sudo systemctl status nautilus-socat-bridge --no-pager | head -5
elif pgrep -f "socat.*VSOCK-CONNECT" > /dev/null; then
    echo -e "${GREEN}✓ PASS: VSOCK proxy process is running${NC}"
    pgrep -f "socat.*VSOCK-CONNECT"
else
    echo -e "${RED}✗ FAIL: VSOCK proxy is not running${NC}"
    echo -e "${YELLOW}Fix: Run ./setup-complete.sh or start manually:${NC}"
    echo "  sudo systemctl start nautilus-socat-bridge"
    echo "  OR"
    echo "  sudo socat TCP-LISTEN:3001,reuseaddr,fork VSOCK-CONNECT:$ENCLAVE_CID:3000 &"
fi

wait_for_user

# ============================================================================
# CHECK 4: Can access enclave via HTTP
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 4: Can we access the enclave via HTTP?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

HEALTH_RESPONSE=$(curl -s --max-time 5 http://localhost:3001/health_check 2>/dev/null || echo "")

if [ -n "$HEALTH_RESPONSE" ] && echo "$HEALTH_RESPONSE" | jq . > /dev/null 2>&1; then
    echo -e "${GREEN}✓ PASS: Can access enclave via HTTP${NC}"
    echo "Response:"
    echo "$HEALTH_RESPONSE" | jq .
else
    echo -e "${RED}✗ FAIL: Cannot access enclave via HTTP${NC}"
    echo "Response: $HEALTH_RESPONSE"
    echo -e "${YELLOW}Fix:${NC}"
    echo "  1. Ensure VSOCK proxy is running (Check 3)"
    echo "  2. Wait a moment for server to fully start"
    echo "  3. Check enclave logs for errors"
fi

wait_for_user

# ============================================================================
# CHECK 5: Environment variables in nautilus-oracle/.env
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 5: Are environment variables configured?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ ! -f .env ]; then
    echo -e "${RED}✗ FAIL: .env file not found${NC}"
    echo -e "${YELLOW}Fix: Create .env file with required variables${NC}"
else
    source .env 2>/dev/null || true
    
    MISSING=0
    [ -z "$OPENAI_API_KEY" ] && echo -e "${RED}✗ OPENAI_API_KEY not set${NC}" && MISSING=1
    [ -z "$PACKAGE_ID" ] && echo -e "${RED}✗ PACKAGE_ID not set${NC}" && MISSING=1
    [ -z "$ORACLE_CAP_ID" ] && echo -e "${RED}✗ ORACLE_CAP_ID not set${NC}" && MISSING=1
    
    if [ $MISSING -eq 0 ]; then
        echo -e "${GREEN}✓ PASS: All required environment variables are set${NC}"
        echo "  OPENAI_API_KEY: ${OPENAI_API_KEY:0:20}..."
        echo "  PACKAGE_ID: $PACKAGE_ID"
        echo "  ORACLE_CAP_ID: $ORACLE_CAP_ID"
    else
        echo -e "${RED}✗ FAIL: Missing required environment variables${NC}"
    fi
fi

wait_for_user

# ============================================================================
# CHECK 6: PCR values extracted
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 6: Are PCR values extracted and saved?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ -f build-output.txt ]; then
    PCR0=$(grep -E "PCR0" build-output.txt | head -1 || echo "")
    PCR1=$(grep -E "PCR1" build-output.txt | head -1 || echo "")
    PCR2=$(grep -E "PCR2" build-output.txt | head -1 || echo "")
    
    if [ -n "$PCR0" ] && [ -n "$PCR1" ] && [ -n "$PCR2" ]; then
        echo -e "${GREEN}✓ PASS: PCR values found in build-output.txt${NC}"
        echo "$PCR0"
        echo "$PCR1"
        echo "$PCR2"
    else
        echo -e "${YELLOW}⚠️  Some PCR values missing in build-output.txt${NC}"
        echo -e "${YELLOW}Fix: Rebuild enclave or extract from enclave directly${NC}"
    fi
else
    echo -e "${RED}✗ FAIL: build-output.txt not found${NC}"
    echo -e "${YELLOW}Fix: Rebuild enclave to generate PCR values${NC}"
fi

wait_for_user

# ============================================================================
# CHECK 7: Attestation document can be retrieved
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 7: Can we get attestation document?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

ATTESTATION=$(curl -s --max-time 10 http://localhost:3001/get_attestation 2>/dev/null || echo "")

if [ -n "$ATTESTATION" ] && echo "$ATTESTATION" | jq . > /dev/null 2>&1; then
    echo -e "${GREEN}✓ PASS: Attestation document retrieved${NC}"
    echo "$ATTESTATION" | jq '{attestation_document: .attestation_document[0:50], public_key: .public_key[0:50], timestamp}' 2>/dev/null || echo "Valid JSON"
    
    # Save to file
    echo "$ATTESTATION" > attestation.json
    echo -e "${GREEN}✓ Saved to attestation.json${NC}"
else
    echo -e "${RED}✗ FAIL: Cannot retrieve attestation document${NC}"
    echo -e "${YELLOW}Fix: Check enclave is running and accessible${NC}"
fi

wait_for_user

# ============================================================================
# CHECK 8: Backend configuration
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 8: Is backend configured for Nautilus?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

BACKEND_ENV="../backend/.env"
if [ ! -f "$BACKEND_ENV" ]; then
    echo -e "${YELLOW}⚠️  Backend .env not found at $BACKEND_ENV${NC}"
    echo "Checking common locations..."
    BACKEND_ENV="../../backend/.env"
fi

if [ -f "$BACKEND_ENV" ]; then
    source "$BACKEND_ENV" 2>/dev/null || true
    
    MISSING=0
    [ "$ORACLE_TYPE" != "nautilus" ] && echo -e "${YELLOW}⚠️  ORACLE_TYPE is not 'nautilus' (current: ${ORACLE_TYPE:-not set})${NC}" && MISSING=1
    [ -z "$NAUTILUS_PROXY_URL" ] && echo -e "${RED}✗ NAUTILUS_PROXY_URL not set${NC}" && MISSING=1
    [ -z "$NAUTILUS_ORACLE_CAP_ID" ] && echo -e "${RED}✗ NAUTILUS_ORACLE_CAP_ID not set${NC}" && MISSING=1
    [ -z "$NAUTILUS_REGISTRY_ID" ] && echo -e "${YELLOW}⚠️  NAUTILUS_REGISTRY_ID not set (needed after on-chain registration)${NC}"
    [ -z "$ORACLE_PRIVATE_KEY" ] && echo -e "${RED}✗ ORACLE_PRIVATE_KEY not set${NC}" && MISSING=1
    
    if [ $MISSING -eq 0 ]; then
        echo -e "${GREEN}✓ PASS: Backend is configured for Nautilus${NC}"
    else
        echo -e "${RED}✗ FAIL: Backend configuration incomplete${NC}"
        echo -e "${YELLOW}Fix: Add missing variables to backend/.env${NC}"
    fi
else
    echo -e "${YELLOW}⚠️  Backend .env file not found${NC}"
    echo "Expected at: $BACKEND_ENV"
fi

wait_for_user

# ============================================================================
# CHECK 9: Backend can connect to enclave
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 9: Can backend connect to enclave?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

BACKEND_HEALTH=$(curl -s --max-time 5 http://localhost:4001/api/nautilus/health 2>/dev/null || echo "")

if [ -n "$BACKEND_HEALTH" ] && echo "$BACKEND_HEALTH" | jq . > /dev/null 2>&1; then
    echo -e "${GREEN}✓ PASS: Backend can connect to enclave${NC}"
    echo "$BACKEND_HEALTH" | jq .
else
    echo -e "${YELLOW}⚠️  Backend health check failed or backend not running${NC}"
    echo "Response: $BACKEND_HEALTH"
    echo -e "${YELLOW}Fix:${NC}"
    echo "  1. Ensure backend is running"
    echo "  2. Check backend/.env configuration (Check 8)"
    echo "  3. Verify NAUTILUS_PROXY_URL is correct"
fi

wait_for_user

# ============================================================================
# CHECK 10: On-chain registration (if applicable)
# ============================================================================
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}CHECK 10: Is enclave registered on-chain?${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ -f "$BACKEND_ENV" ]; then
    source "$BACKEND_ENV" 2>/dev/null || true
    
    if [ -n "$NAUTILUS_REGISTRY_ID" ] && [ "$NAUTILUS_REGISTRY_ID" != "" ]; then
        echo -e "${GREEN}✓ PASS: Registry ID is set: $NAUTILUS_REGISTRY_ID${NC}"
        echo -e "${YELLOW}Note: Verify this matches the on-chain registry${NC}"
    else
        echo -e "${YELLOW}⚠️  NAUTILUS_REGISTRY_ID not set${NC}"
        echo -e "${YELLOW}Fix: Register enclave on-chain with PCR values${NC}"
        echo "  See NEXT_STEPS.md for instructions"
    fi
else
    echo -e "${YELLOW}⚠️  Cannot check (backend .env not found)${NC}"
fi

wait_for_user

# ============================================================================
# SUMMARY
# ============================================================================
echo -e "${GREEN}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   ✅ Verification Complete!                                  ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo "Summary:"
echo "  ✓ Enclave running: $ENCLAVE_ID"
echo "  ✓ Enclave CID: $ENCLAVE_CID"
echo "  ✓ VSOCK proxy: $(sudo systemctl is-active nautilus-socat-bridge 2>/dev/null && echo 'Running' || echo 'Check manually')"
echo "  ✓ HTTP access: $(curl -s --max-time 2 http://localhost:3001/health_check > /dev/null && echo 'Working' || echo 'Not working')"
echo ""
echo "Next steps:"
echo "  1. Fix any failed checks above"
echo "  2. Register enclave on-chain (if not done)"
echo "  3. Test end-to-end resolution"
echo "  4. Monitor logs and health"
echo ""

