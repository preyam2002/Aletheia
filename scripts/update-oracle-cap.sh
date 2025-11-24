#!/bin/bash
# Quick fix: Update oracle capability to support attestation
# This creates a NEW oracle capability with requires_attestation=true

set -e

# Get current oracle cap ID from environment or argument
ORACLE_CAP_ID="${1:-${NAUTILUS_ORACLE_CAP_ID}}"

if [ -z "$ORACLE_CAP_ID" ]; then
  echo "❌ Error: Oracle capability ID required"
  echo ""
  echo "Usage:"
  echo "  ./scripts/update-oracle-cap.sh <existing-oracle-cap-id>"
  echo ""
  echo "Or set NAUTILUS_ORACLE_CAP_ID environment variable"
  exit 1
fi

echo "🔐 Creating attestation-enabled oracle capability..."
echo "   Using existing cap: $ORACLE_CAP_ID"
echo ""

# Run the TypeScript script
cd "$(dirname "$0")/.."
ts-node scripts/create-nautilus-oracle-cap.ts "$ORACLE_CAP_ID"

