#!/bin/bash
# Nautilus Oracle Diagnosis Script
# Run this to diagnose all issues

# Don't exit on errors - we want to see all diagnostics
set +e

echo "╔══════════════════════════════════════════════════════════════╗"
echo "║   Nautilus Oracle - Complete Diagnosis                      ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# 1. Check Enclave Status
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}1. Enclave Status${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

ENCLAVE_INFO=$(sudo nitro-cli describe-enclaves 2>/dev/null || echo "[]")
ENCLAVE_COUNT=$(echo "$ENCLAVE_INFO" | jq -r 'length' 2>/dev/null || echo "0")

if [ "$ENCLAVE_COUNT" != "0" ] && [ "$ENCLAVE_COUNT" != "null" ]; then
    ENCLAVE_ID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveID' 2>/dev/null)
    ENCLAVE_CID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveCID' 2>/dev/null)
    ENCLAVE_STATE=$(echo "$ENCLAVE_INFO" | jq -r '.[0].State' 2>/dev/null)
    
    echo -e "${GREEN}✓ Enclave is running${NC}"
    echo "  ID: $ENCLAVE_ID"
    echo "  CID: $ENCLAVE_CID"
    echo "  State: $ENCLAVE_STATE"
else
    echo -e "${RED}✗ No enclave running${NC}"
    exit 1
fi

# 2. Check VSOCK Proxy
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}2. VSOCK Proxy Status${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if sudo systemctl is-active --quiet nautilus-socat-bridge 2>/dev/null; then
    echo -e "${GREEN}✓ VSOCK proxy service is running${NC}"
    sudo systemctl status nautilus-socat-bridge --no-pager | head -3
elif pgrep -f "socat.*VSOCK-CONNECT" > /dev/null; then
    echo -e "${GREEN}✓ VSOCK proxy process is running${NC}"
    pgrep -f "socat.*VSOCK-CONNECT"
else
    echo -e "${RED}✗ VSOCK proxy is NOT running${NC}"
fi

# 3. Test HTTP Access
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}3. HTTP Access Test${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

HEALTH_RESPONSE=$(curl -s --max-time 5 http://localhost:3001/health_check 2>&1)
HEALTH_EXIT=$?

if [ $HEALTH_EXIT -eq 0 ] && echo "$HEALTH_RESPONSE" | jq . > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Can access enclave via HTTP${NC}"
    echo "Response:"
    echo "$HEALTH_RESPONSE" | jq . 2>/dev/null || echo "$HEALTH_RESPONSE"
else
    echo -e "${RED}✗ Cannot access enclave via HTTP${NC}"
    echo "Response: $HEALTH_RESPONSE"
    echo "Exit code: $HEALTH_EXIT"
fi

# 4. Check Environment Variables
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}4. Environment Variables${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ -f .env ]; then
    source .env 2>/dev/null || true
    MISSING=0
    [ -z "$OPENAI_API_KEY" ] && echo -e "${RED}✗ OPENAI_API_KEY not set${NC}" && MISSING=1
    [ -z "$PACKAGE_ID" ] && echo -e "${RED}✗ PACKAGE_ID not set${NC}" && MISSING=1
    [ -z "$ORACLE_CAP_ID" ] && echo -e "${RED}✗ ORACLE_CAP_ID not set${NC}" && MISSING=1
    
    if [ $MISSING -eq 0 ]; then
        echo -e "${GREEN}✓ All required env vars are set${NC}"
    fi
else
    echo -e "${RED}✗ .env file not found${NC}"
fi

# 5. Check Network Configuration
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}5. Network Configuration${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Instance Type: $(curl -s --max-time 2 http://169.254.169.254/latest/meta-data/instance-type 2>/dev/null || echo 'unknown')"
echo "Available CPUs: $(nproc)"
echo "Network interfaces:"
ip addr show | grep -E "^[0-9]+:|inet " | head -10

# 6. Check Enclave Console (if possible)
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}6. Enclave Console Logs (last 20 lines)${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

CONSOLE_OUTPUT=$(sudo nitro-cli console --enclave-id "$ENCLAVE_ID" 2>&1 | tail -20 || echo "Console access failed")
if [ "$CONSOLE_OUTPUT" != "Console access failed" ]; then
    echo "$CONSOLE_OUTPUT"
else
    echo -e "${YELLOW}⚠️  Cannot access console (this is normal if enclave is running)${NC}"
    echo "Checking error logs instead..."
    sudo cat /var/log/nitro_enclaves/err*.log 2>/dev/null | tail -10 || echo "No recent errors"
fi

# 7. Test External Connectivity from Enclave
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}7. External Service Connectivity${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ -n "$HEALTH_RESPONSE" ] && echo "$HEALTH_RESPONSE" | jq . > /dev/null 2>&1; then
    OPENAI_STATUS=$(echo "$HEALTH_RESPONSE" | jq -r '.checks[] | select(.[0]=="openai") | .[1]' 2>/dev/null || echo "unknown")
    WALRUS_STATUS=$(echo "$HEALTH_RESPONSE" | jq -r '.checks[] | select(.[0]=="walrus") | .[1]' 2>/dev/null || echo "unknown")
    SUI_STATUS=$(echo "$HEALTH_RESPONSE" | jq -r '.checks[] | select(.[0]=="sui") | .[1]' 2>/dev/null || echo "unknown")
    
    [ "$OPENAI_STATUS" = "true" ] && echo -e "${GREEN}✓ OpenAI: Connected${NC}" || echo -e "${RED}✗ OpenAI: Failed${NC}"
    [ "$WALRUS_STATUS" = "true" ] && echo -e "${GREEN}✓ Walrus: Connected${NC}" || echo -e "${RED}✗ Walrus: Failed${NC}"
    [ "$SUI_STATUS" = "true" ] && echo -e "${GREEN}✓ Sui RPC: Connected${NC}" || echo -e "${RED}✗ Sui RPC: Failed${NC}"
    
    if [ "$OPENAI_STATUS" != "true" ] || [ "$WALRUS_STATUS" != "true" ] || [ "$SUI_STATUS" != "true" ]; then
        echo ""
        echo -e "${YELLOW}⚠️  Enclave cannot reach external services${NC}"
        echo "This is likely a network/DNS issue inside the enclave."
        echo "Nitro Enclaves need network access configured."
    fi
else
    echo -e "${RED}✗ Cannot test (enclave not accessible)${NC}"
fi

# 8. Check Proxy Service
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}8. Proxy Service Status${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if pgrep -f "proxy-server.js" > /dev/null; then
    echo -e "${GREEN}✓ Proxy service is running${NC}"
    PROXY_HEALTH=$(curl -s --max-time 5 http://localhost:8080/health 2>/dev/null || echo "")
    if [ -n "$PROXY_HEALTH" ]; then
        echo "Proxy health: $PROXY_HEALTH"
    fi
else
    echo -e "${YELLOW}⚠️  Proxy service not running (optional)${NC}"
fi

# 9. Summary
echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}Summary${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Enclave: $([ "$ENCLAVE_COUNT" != "0" ] && echo "✓ Running" || echo "✗ Not running")"
echo "VSOCK Proxy: $(sudo systemctl is-active nautilus-socat-bridge 2>/dev/null && echo "✓ Running" || echo "✗ Not running")"
echo "HTTP Access: $([ -n "$HEALTH_RESPONSE" ] && echo "$HEALTH_RESPONSE" | jq . > /dev/null 2>&1 && echo "✓ Working" || echo "✗ Failed")"
echo "External Services: $([ "$OPENAI_STATUS" = "true" ] && [ "$WALRUS_STATUS" = "true" ] && [ "$SUI_STATUS" = "true" ] && echo "✓ All connected" || echo "✗ Some failed")"

echo ""
echo "Next steps if services are failing:"
echo "  1. Check if enclave has network access configured"
echo "  2. Verify DNS is working inside enclave"
echo "  3. Check if environment variables are loaded in enclave"
echo "  4. Review enclave console logs for specific errors"
echo ""

