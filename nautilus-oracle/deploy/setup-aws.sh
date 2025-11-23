#!/bin/bash
# AWS EC2 + Nitro Enclave Setup Script
# This script sets up an EC2 instance with Nitro Enclave support for the Nautilus Oracle

set -e

echo "🚀 Nautilus Oracle AWS Setup"
echo "================================"

# Configuration
REGION="${AWS_REGION:-us-east-1}"
INSTANCE_TYPE="${INSTANCE_TYPE:-c6i.xlarge}"  # Nitro Enclave supported instance
AMI_ID="${AMI_ID:-ami-0c55b159cbfafe1f0}"  # Amazon Linux 2023 AMI (update for your region)
KEY_NAME="${KEY_NAME:-nautilus-oracle-key}"
SECURITY_GROUP_NAME="nautilus-oracle-sg"

echo "📋 Configuration:"
echo "  Region: $REGION"
echo "  Instance Type: $INSTANCE_TYPE"
echo "  AMI: $AMI_ID"
echo "  Key Pair: $KEY_NAME"
echo ""

# Check if key pair exists
if ! aws ec2 describe-key-pairs --key-names "$KEY_NAME" --region "$REGION" &>/dev/null; then
    echo "🔑 Creating key pair: $KEY_NAME"
    aws ec2 create-key-pair \
        --key-name "$KEY_NAME" \
        --query 'KeyMaterial' \
        --output text \
        --region "$REGION" > "${KEY_NAME}.pem"
    chmod 400 "${KEY_NAME}.pem"
    echo "✅ Key pair created and saved to ${KEY_NAME}.pem"
else
    echo "✅ Key pair $KEY_NAME already exists"
fi

# Create security group
echo ""
echo "🔒 Setting up security group..."
SG_ID=$(aws ec2 describe-security-groups \
    --filters "Name=group-name,Values=$SECURITY_GROUP_NAME" \
    --query 'SecurityGroups[0].GroupId' \
    --output text \
    --region "$REGION" 2>/dev/null || echo "None")

if [ "$SG_ID" = "None" ]; then
    echo "Creating security group: $SECURITY_GROUP_NAME"
    SG_ID=$(aws ec2 create-security-group \
        --group-name "$SECURITY_GROUP_NAME" \
        --description "Security group for Nautilus Oracle with Nitro Enclave" \
        --query 'GroupId' \
        --output text \
        --region "$REGION")
    echo "✅ Security group created: $SG_ID"
else
    echo "✅ Security group already exists: $SG_ID"
fi

# Add security group rules
echo "Setting up security group rules..."
aws ec2 authorize-security-group-ingress \
    --group-id "$SG_ID" \
    --protocol tcp \
    --port 22 \
    --cidr 0.0.0.0/0 \
    --region "$REGION" 2>/dev/null || echo "  SSH rule already exists"

aws ec2 authorize-security-group-ingress \
    --group-id "$SG_ID" \
    --protocol tcp \
    --port 3000 \
    --cidr 0.0.0.0/0 \
    --region "$REGION" 2>/dev/null || echo "  Oracle API rule already exists"

echo "✅ Security group configured"

# Launch EC2 instance with Nitro Enclave support
echo ""
echo "🖥️  Launching EC2 instance..."
INSTANCE_ID=$(aws ec2 run-instances \
    --image-id "$AMI_ID" \
    --instance-type "$INSTANCE_TYPE" \
    --key-name "$KEY_NAME" \
    --security-group-ids "$SG_ID" \
    --enclave-options 'Enabled=true' \
    --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=nautilus-oracle}]' \
    --query 'Instances[0].InstanceId' \
    --output text \
    --region "$REGION")

echo "✅ Instance launched: $INSTANCE_ID"
echo "⏳ Waiting for instance to be running..."

aws ec2 wait instance-running --instance-ids "$INSTANCE_ID" --region "$REGION"

# Get public IP
PUBLIC_IP=$(aws ec2 describe-instances \
    --instance-ids "$INSTANCE_ID" \
    --query 'Reservations[0].Instances[0].PublicIpAddress' \
    --output text \
    --region "$REGION")

echo ""
echo "========================================="
echo "✅ AWS Infrastructure Setup Complete!"
echo "========================================="
echo "Instance ID: $INSTANCE_ID"
echo "Public IP: $PUBLIC_IP"
echo "Key File: ${KEY_NAME}.pem"
echo ""
echo "Next steps:"
echo "1. SSH into the instance:"
echo "   ssh -i ${KEY_NAME}.pem ec2-user@$PUBLIC_IP"
echo ""
echo "2. Install Nitro CLI and dependencies (run on EC2):"
echo "   sudo yum install -y aws-nitro-enclaves-cli aws-nitro-enclaves-cli-devel docker"
echo "   sudo usermod -aG ne ec2-user"
echo "   sudo usermod -aG docker ec2-user"
echo "   sudo systemctl enable --now docker"
echo "   sudo systemctl enable --now nitro-enclaves-allocator.service"
echo ""
echo "3. Transfer and build the oracle enclave"
echo "   scp -i ${KEY_NAME}.pem -r nautilus-oracle ec2-user@$PUBLIC_IP:~/"
echo ""
echo "========================================="

# Save configuration
cat > deploy-config.sh <<EOF
export AWS_REGION="$REGION"
export INSTANCE_ID="$INSTANCE_ID"
export PUBLIC_IP="$PUBLIC_IP"
export KEY_FILE="${KEY_NAME}.pem"
export SECURITY_GROUP_ID="$SG_ID"
EOF

echo "Configuration saved to deploy-config.sh"
