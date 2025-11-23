#!/bin/bash
# Deploy Nautilus Oracle Enclave to AWS Nitro EC2
# Run this script from your local machine

set -e

# Load configuration
if [ ! -f "deploy-config.sh" ]; then
    echo "❌ Error: deploy-config.sh not found"
    echo "Run setup-aws.sh first to create AWS infrastructure"
    exit 1
fi

source deploy-config.sh

echo "🚀 Deploying Nautilus Oracle to AWS Nitro Enclave"
echo "=================================================="
echo "Target: $PUBLIC_IP"
echo ""

# Transfer oracle code to EC2
echo "📤 Transferring oracle code to EC2..."
scp -i "$KEY_FILE" -r ../nautilus-oracle "ec2-user@$PUBLIC_IP:~/" || {
    echo "❌ Failed to transfer files"
    exit 1
}

echo "✅ Files transferred"

# SSH into instance and build enclave
echo ""
echo "🔨 Building enclave on EC2..."
ssh -i "$KEY_FILE" "ec2-user@$PUBLIC_IP" <<'ENDSSH'
cd nautilus-oracle

# Build Docker image
echo "📦 Building Docker image..."
docker build -t nautilus-oracle:latest -f Dockerfile .

# Build enclave image
echo "🔐 Building Nitro Enclave image..."
nitro-cli build-enclave \
    --docker-uri nautilus-oracle:latest \
    --output-file oracle.eif > build-output.txt

echo ""
echo "✅ Enclave built successfully!"
echo "📋 PCR Values:"
grep "PCR" build-output.txt

# Extract PCR values
PCR0=$(grep "PCR0" build-output.txt | awk '{print $2}')
PCR1=$(grep "PCR1" build-output.txt | awk '{print $2}')
PCR2=$(grep "PCR2" build-output.txt | awk '{print $2}')

echo ""
echo "========================================="
echo "PCR Values (save these for on-chain registration):"
echo "PCR0: $PCR0"
echo "PCR1: $PCR1"
echo "PCR2: $PCR2"
echo "========================================="

# Save PCR values
cat > pcr-values.json <<EOF
{
  "pcr0": "$PCR0",
  "pcr1": "$PCR1",
  "pcr2": "$PCR2",
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF

echo "✅ PCR values saved to pcr-values.json"
ENDSSH

echo ""
echo "📥 Downloading PCR values..."
scp -i "$KEY_FILE" "ec2-user@$PUBLIC_IP:~/nautilus-oracle/pcr-values.json" ./

echo ""
echo "========================================="
echo "✅ Deployment Complete!"
echo "========================================="
echo ""
echo "Next steps:"
echo "1. Register PCR values on-chain:"
echo "   sui client call --function create_enclave_registry \\"
echo "     --module nautilus_oracle \\"
echo "     --package YOUR_PACKAGE_ID \\"
echo "     --args <pcr0> <pcr1> <pcr2>"
echo ""
echo "2. Start the enclave:"
echo "   ssh -i $KEY_FILE ec2-user@$PUBLIC_IP"
echo "   cd nautilus-oracle && make run-enclave"
echo ""
echo "3. Verify enclave is running:"
echo "   curl http://$PUBLIC_IP:3000/health_check"
echo ""
