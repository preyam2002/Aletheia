#!/bin/bash
# Quick script to register enclave on-chain

cd ~/Aletheia/nautilus-oracle

# Extract PCR values
PCR0=$(grep "PCR0" build-output.txt | awk '{print $2}' | head -1)
PCR1=$(grep "PCR1" build-output.txt | awk '{print $2}' | head -1)
PCR2=$(grep "PCR2" build-output.txt | awk '{print $2}' | head -1)

# Load env vars
source .env

# Get admin cap ID (you need to set this)
ADMIN_CAP_ID=${NAUTILUS_ADMIN_CAP_ID:-"0x..."}

# Validate PCR lengths (should be 96 hex chars = 48 bytes)
if [ ${#PCR0} -ne 96 ] || [ ${#PCR1} -ne 96 ] || [ ${#PCR2} -ne 96 ]; then
  echo "❌ Error: PCR values must be 96 hex characters (48 bytes)"
  echo "PCR0 length: ${#PCR0}"
  echo "PCR1 length: ${#PCR1}"
  echo "PCR2 length: ${#PCR2}"
  exit 1
fi

echo "Registering enclave with PCR values..."
echo "PCR0: $PCR0 (${#PCR0} chars)"
echo "PCR1: $PCR1 (${#PCR1} chars)"
echo "PCR2: $PCR2 (${#PCR2} chars)"
echo "Admin Cap: $ADMIN_CAP_ID"
echo ""

# Register via Sui CLI - use hex format with 0x prefix for vector<u8>
sui client call \
  --package $PACKAGE_ID \
  --module nautilus_oracle \
  --function create_enclave_registry \
  --args "0x$PCR0" "0x$PCR1" "0x$PCR2" $ADMIN_CAP_ID \
  --gas-budget 10000000

echo ""
echo "✅ Check transaction output for registry ID"
echo "Save the registry ID and add to backend .env as NAUTILUS_REGISTRY_ID"

