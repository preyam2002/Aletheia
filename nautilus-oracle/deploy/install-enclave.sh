#!/bin/bash
# Script to run on EC2 instance to install and configure Nitro Enclave

set -e

echo "🔧 Installing Nitro Enclave Dependencies"
echo "=========================================="

# Update system
echo "📦 Updating system packages..."
sudo yum update -y

# Install Nitro Enclaves CLI
echo "📥 Installing AWS Nitro Enclaves CLI..."
sudo yum install -y aws-nitro-enclaves-cli aws-nitro-enclaves-cli-devel

# Install Docker
echo "🐳 Installing Docker..."
sudo yum install -y docker
sudo systemctl enable docker
sudo systemctl start docker

# Add user to necessary groups
echo "👤 Configuring user permissions..."
sudo usermod -aG ne ec2-user
sudo usermod -aG docker ec2-user

# Configure Nitro Enclaves allocator
echo "⚙️  Configuring Nitro Enclaves..."
sudo systemctl enable nitro-enclaves-allocator.service
sudo systemctl start nitro-enclaves-allocator.service

# Configure enclave resources
echo "💾 Allocating enclave resources..."
sudo tee /etc/nitro_enclaves/allocator.yaml > /dev/null <<EOF
---
# Enclave configuration
memory_mib: 4096
cpu_count: 2
EOF

sudo systemctl restart nitro-enclaves-allocator.service

# Install build dependencies
echo "🛠️  Installing build tools..."
sudo yum install -y git make jq

# Install Rust (for building the oracle)
echo "🦀 Installing Rust..."
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"

echo ""
echo "========================================="
echo "✅ Nitro Enclave Setup Complete!"
echo "========================================="
echo ""
echo "⚠️  IMPORTANT: You must log out and back in for group changes to take effect"
echo ""
echo "Next steps:"
echo "1. Log out and back in (or run: newgrp ne && newgrp docker)"
echo "2. Build the enclave: cd nautilus-oracle && make build-enclave"
echo "3. Run the enclave: make run-enclave"
echo ""
