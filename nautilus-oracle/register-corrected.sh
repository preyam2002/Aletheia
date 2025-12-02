#!/bin/bash
# Corrected command to register enclave registry
# The issue was: wrong argument order and missing 0x prefix on PCR values

PACKAGE_ID="0xdd8bfda9da5fed3f5e622d253eeced651fedba300139a8a8384acf70984b2f2f"
ADMIN_CAP_ID="0x4b70f70961f4eb928319e03b5343794909bc83fe7921c46d21d3b1440f832fb8"

# PCR values (must be 96 hex chars = 48 bytes)
PCR0="1edf29eeb0f8a9ce823bd38fa5ef49d3132630d413dc9a8b7f8ca1585f82bcd390478c88803ca87ae440296c492b10c7"
PCR1="4b4d5b3661b3efc12920900c80e126e4ce783c522de6c02a2a5bf7af3a2b9327b86776f188e4be1c1c404a129dbda493"
PCR2="fa79a8015ec3b69054dcd6c7537c7d315bc20a71a56ab285120447dc155126d3844a30508e0f18402b6f9365c17ffd03"

echo "Registering enclave registry..."
echo "PCR0: $PCR0 (${#PCR0} chars)"
echo "PCR1: $PCR1 (${#PCR1} chars)"
echo "PCR2: $PCR2 (${#PCR2} chars)"
echo "Admin Cap: $ADMIN_CAP_ID"
echo ""

# Corrected command: PCR0, PCR1, PCR2, AdminCap (with 0x prefix on PCRs)
sui client call \
  --package $PACKAGE_ID \
  --module nautilus_oracle \
  --function create_enclave_registry \
  --args "0x$PCR0" "0x$PCR1" "0x$PCR2" $ADMIN_CAP_ID \
  --gas-budget 10000000

echo ""
echo "✅ If successful, save the registry ID from the transaction output"
echo "Add it to backend .env as: NAUTILUS_REGISTRY_ID=0x..."




