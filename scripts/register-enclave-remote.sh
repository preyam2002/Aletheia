#!/bin/bash
# Register enclave key on remote EC2 instance

BACKEND_URL="${1:-http://51.20.255.221:4001}"
ADMIN_CAP_ID="${2:-0x4b70f70961f4eb928319e03b5343794909bc83fe7921c46d21d3b1440f832fb8}"

echo "🔐 Registering Nautilus Enclave Key via backend API"
echo "   Backend: $BACKEND_URL"
echo "   Admin Cap: $ADMIN_CAP_ID"
echo ""

# Try the API endpoint
RESPONSE=$(curl -s -X POST "$BACKEND_URL/api/nautilus/admin/register-key" \
  -H "Content-Type: application/json" \
  -w "\n%{http_code}")

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
  echo "✅ Success! Enclave key registered"
  echo "$BODY" | jq .
else
  echo "❌ Failed (HTTP $HTTP_CODE)"
  echo "$BODY"
  echo ""
  echo "💡 You may need to:"
  echo "   1. SSH into EC2 and run the script there"
  echo "   2. Or ensure NAUTILUS_ADMIN_CAP_ID is set in backend/.env on EC2"
fi
