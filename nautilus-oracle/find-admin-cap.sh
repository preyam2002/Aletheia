#!/bin/bash
# Find AdminCapability ID for Nautilus Oracle

cd ~/Aletheia/nautilus-oracle
source .env

if [ -z "$PACKAGE_ID" ]; then
  echo "❌ PACKAGE_ID not set in .env"
  exit 1
fi

echo "🔍 Searching for AdminCapability..."
echo "Package ID: $PACKAGE_ID"
echo ""

# Get active address
ACTIVE_ADDR=$(sui client active-address)

if [ -z "$ACTIVE_ADDR" ]; then
  echo "❌ No active address found"
  exit 1
fi

echo "Active address: $ACTIVE_ADDR"
echo ""

# Query owned objects
echo "📡 Querying owned objects..."
ADMIN_CAP_TYPE="${PACKAGE_ID}::nautilus_oracle::AdminCapability"

# Use sui client to find the object
ADMIN_CAP_ID=$(sui client objects --json | jq -r --arg TYPE "$ADMIN_CAP_TYPE" '.[] | select(.data.type == $TYPE) | .data.objectId' | head -1)

if [ -z "$ADMIN_CAP_ID" ] || [ "$ADMIN_CAP_ID" = "null" ]; then
  echo "⚠️  Not found in active address. Checking all addresses..."
  
  # Try to find in transaction history
  echo "📜 Checking recent transactions..."
  ADMIN_CAP_ID=$(sui client transactions --limit 50 --json | jq -r --arg TYPE "$ADMIN_CAP_TYPE" '.[] | .objectChanges[]? | select(.type == "created") | select(.objectType == $TYPE) | .objectId' | head -1)
fi

if [ -z "$ADMIN_CAP_ID" ] || [ "$ADMIN_CAP_ID" = "null" ]; then
  echo ""
  echo "❌ AdminCapability not found!"
  echo ""
  echo "💡 Options:"
  echo "1. Check if the contract was deployed with a different address"
  echo "2. The AdminCapability was transferred to another address"
  echo "3. Search manually:"
  echo "   sui client objects | grep AdminCapability"
  echo ""
  echo "Or query by type:"
  echo "   sui client objects --json | jq -r '.[] | select(.data.type | contains(\"AdminCapability\")) | .data.objectId'"
  exit 1
fi

echo "✅ Found AdminCapability ID: $ADMIN_CAP_ID"
echo ""
echo "Add to .env:"
echo "NAUTILUS_ADMIN_CAP_ID=$ADMIN_CAP_ID"

