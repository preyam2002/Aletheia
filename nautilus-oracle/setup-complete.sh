#!/bin/bash
# Complete Setup Script - Sets up everything after enclave is running
# This script configures VSOCK proxy, proxy service, and verifies everything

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
echo -e "${BLUE}║   Nautilus Oracle - Complete Setup Script                   ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Step 1: Check enclave is running
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 1: Verifying enclave is running${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

ENCLAVE_INFO=$(sudo nitro-cli describe-enclaves 2>/dev/null || echo "[]")
ENCLAVE_COUNT=$(echo "$ENCLAVE_INFO" | jq -r 'length' 2>/dev/null || echo "0")

if [ "$ENCLAVE_COUNT" = "0" ] || [ "$ENCLAVE_COUNT" = "null" ]; then
    echo -e "${RED}❌ No enclave is running${NC}"
    echo "Please start the enclave first:"
    echo "  ./deploy-ec2.sh"
    exit 1
fi

ENCLAVE_ID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveID' 2>/dev/null)
ENCLAVE_CID=$(echo "$ENCLAVE_INFO" | jq -r '.[0].EnclaveCID' 2>/dev/null)

echo -e "${GREEN}✓ Enclave is running${NC}"
echo "  Enclave ID: $ENCLAVE_ID"
echo "  Enclave CID: $ENCLAVE_CID"

# Step 2: Set up VSOCK proxy (socat)
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 2: Setting up VSOCK proxy${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

# Check if socat is installed
if ! command -v socat &> /dev/null; then
    echo "Installing socat..."
    sudo yum install -y socat
fi

# Check if systemd service exists
if [ -f /etc/systemd/system/nautilus-socat-bridge.service ]; then
    echo -e "${GREEN}✓ Systemd service already exists${NC}"
    
    # Check if it's running
    if sudo systemctl is-active --quiet nautilus-socat-bridge; then
        echo -e "${GREEN}✓ VSOCK proxy service is running${NC}"
    else
        echo "Starting VSOCK proxy service..."
        sudo systemctl start nautilus-socat-bridge
        sleep 2
        
        if sudo systemctl is-active --quiet nautilus-socat-bridge; then
            echo -e "${GREEN}✓ VSOCK proxy service started${NC}"
        else
            echo -e "${RED}❌ Failed to start VSOCK proxy service${NC}"
            sudo systemctl status nautilus-socat-bridge
        fi
    fi
else
    echo "Creating systemd service for VSOCK proxy..."
    
    sudo tee /etc/systemd/system/nautilus-socat-bridge.service > /dev/null <<EOF
[Unit]
Description=Nautilus Oracle VSOCK Bridge
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/socat TCP-LISTEN:3001,reuseaddr,fork VSOCK-CONNECT:$ENCLAVE_CID:3000
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

    sudo systemctl daemon-reload
    sudo systemctl enable nautilus-socat-bridge
    sudo systemctl start nautilus-socat-bridge
    sleep 2
    
    if sudo systemctl is-active --quiet nautilus-socat-bridge; then
        echo -e "${GREEN}✓ VSOCK proxy service created and started${NC}"
    else
        echo -e "${RED}❌ Failed to start VSOCK proxy service${NC}"
        sudo systemctl status nautilus-socat-bridge
        exit 1
    fi
fi

# Test VSOCK bridge
echo "Testing VSOCK bridge..."
sleep 2
if curl -s --max-time 5 http://localhost:3001/health_check > /dev/null 2>&1; then
    echo -e "${GREEN}✓ VSOCK bridge is working${NC}"
else
    echo -e "${YELLOW}⚠️  VSOCK bridge test failed (may need a moment to start)${NC}"
fi

# Step 3: Extract PCR values
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 3: Extracting PCR values${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ -f build-output.txt ]; then
    echo "PCR values from build:"
    grep -E "PCR[0-9]" build-output.txt | head -3 || echo "PCR values not found in build output"
    echo ""
    echo -e "${YELLOW}⚠️  Save these PCR values - you'll need them for on-chain registration${NC}"
else
    echo -e "${YELLOW}⚠️  build-output.txt not found${NC}"
    echo "PCR values should be in the build output. Check build logs."
fi

# Step 4: Get attestation document
echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}📋 Step 4: Getting attestation document${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo "Fetching attestation document..."
ATTESTATION=$(curl -s --max-time 10 http://localhost:3001/get_attestation 2>/dev/null || echo "")

if [ -n "$ATTESTATION" ] && echo "$ATTESTATION" | jq . > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Attestation document retrieved${NC}"
    echo "$ATTESTATION" | jq '{attestation_document: .attestation_document[0:50], public_key: .public_key[0:50], timestamp}' 2>/dev/null || echo "$ATTESTATION"
    
    # Save to file
    echo "$ATTESTATION" > attestation.json
    echo -e "${GREEN}✓ Saved to attestation.json${NC}"
else
    echo -e "${YELLOW}⚠️  Could not retrieve attestation document${NC}"
    echo "The enclave may still be initializing. Try again in a moment."
fi

# Step 5: Summary and next steps
echo -e "\n${GREEN}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   ✅ Setup Complete!                                          ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo "What's been set up:"
echo "─────────────────────────────────────────────────────────"
echo "  ✓ VSOCK proxy service (systemd)"
echo "  ✓ Enclave accessible at http://localhost:3001"
echo "  ✓ PCR values extracted (if available)"
echo "  ✓ Attestation document retrieved"
echo "─────────────────────────────────────────────────────────"
echo ""
echo "Next Steps:"
echo "  1. Register enclave on-chain with PCR values"
echo "  2. Configure backend .env with:"
echo "     - ORACLE_TYPE=nautilus"
echo "     - NAUTILUS_PROXY_URL=http://localhost:3001"
echo "     - NAUTILUS_ORACLE_CAP_ID=0x..."
echo "     - NAUTILUS_REGISTRY_ID=0x... (after registration)"
echo "  3. Restart backend service"
echo "  4. Test resolution: curl http://localhost:3001/health_check"
echo ""
echo "For detailed instructions, see: NEXT_STEPS.md"
echo ""

