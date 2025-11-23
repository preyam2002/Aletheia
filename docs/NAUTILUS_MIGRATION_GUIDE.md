# Nautilus Oracle Migration Guide

## Complete Guide to Migrating Aletheia Oracle to AWS Nitro Enclaves

This guide provides step-by-step instructions for migrating the current Node.js oracle to a production-ready Nautilus-based oracle running in AWS Nitro Enclaves.

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Architecture](#architecture)
4. [Phase 1: AWS Infrastructure Setup](#phase-1-aws-infrastructure-setup)
5. [Phase 2: Build and Deploy Enclave](#phase-2-build-and-deploy-enclave)
6. [Phase 3: Smart Contract Updates](#phase-3-smart-contract-updates)
7. [Phase 4: Testing and Verification](#phase-4-testing-and-verification)
8. [Phase 5: Production Deployment](#phase-5-production-deployment)
9. [Troubleshooting](#troubleshooting)
10. [Cost Estimation](#cost-estimation)

---

## Overview

### Current Architecture (Node.js Oracle)

```
┌─────────────────┐
│   Node.js       │
│   Oracle        │  ← Trust required
│   (oracle/)     │  ← No cryptographic proof
└─────────────────┘
        ↓
   Sui Blockchain
```

**Limitations:**
- Requires trusting the oracle operator
- No verifiable execution
- Operator can manipulate results
- Suitable for development/testing only

### Target Architecture (Nautilus Oracle)

```
┌─────────────────────────────┐
│   AWS Nitro Enclave (TEE)   │
│   ┌───────────────────┐     │
│   │  Rust Oracle      │     │  ← Isolated execution
│   │  (Walrus + AI)    │     │  ← Generates attestations
│   └───────────────────┘     │
└─────────────────────────────┘
            ↓
    Attestation Document
            ↓
┌─────────────────────────────┐
│   Sui Smart Contract        │
│   Verifies Attestation      │  ← Cryptographic verification
│   Accepts Oracle Result     │  ← Trustless
└─────────────────────────────┘
```

**Benefits:**
- Hardware-isolated execution
- Cryptographic attestations
- On-chain verification
- Trustless operation
- Production-grade security

---

## Prerequisites

### Required Skills
- Basic AWS experience (EC2, security groups)
- Rust programming (or willingness to learn)
- Sui Move contract development
- Command line proficiency

### Required Tools
- AWS account with appropriate IAM permissions
- AWS CLI configured with credentials
- Docker installed locally
- Sui CLI installed
- SSH client

### Required Accounts/Services
- AWS account (for EC2 + Nitro Enclaves)
- OpenAI API key
- Sui wallet with testnet SUI
- Access to Walrus testnet

### Budget
- AWS costs: ~$100-200/month for c6i.xlarge instance (24/7)
- See [Cost Estimation](#cost-estimation) for details

---

## Architecture

### Component Overview

#### 1. **Rust Oracle (nautilus-oracle/)**
- Runs inside AWS Nitro Enclave
- Written in Rust for TEE compatibility
- Components:
  - `walrus.rs` - Fetch evidence from Walrus
  - `openai.rs` - Verify claims with GPT-4
  - `attestation.rs` - Generate Nitro attestations
  - `resolution.rs` - Submit to Sui blockchain
  - `main.rs` - HTTP server for enclave API

#### 2. **AWS Nitro Enclave**
- Hardware-isolated compute environment
- Generates cryptographic attestations
- No direct network access (proxied through parent EC2)
- Communicates via vsock protocol

#### 3. **Smart Contracts (contracts/sources/)**
- `nautilus_oracle.move` - Enclave registry and attestation verification
- `oracle.move` - Enhanced with attestation support
- `lmsr_market.move` - (Future) Attestation-based resolution

#### 4. **Deployment Scripts (nautilus-oracle/deploy/)**
- `setup-aws.sh` - Provision AWS infrastructure
- `install-enclave.sh` - Configure EC2 for Nitro Enclaves
- `deploy-enclave.sh` - Build and deploy oracle enclave

---

## Phase 1: AWS Infrastructure Setup

### Step 1.1: Provision AWS Infrastructure

From your local machine:

```bash
cd nautilus-oracle/deploy

# Set AWS credentials if not already configured
export AWS_ACCESS_KEY_ID="your-access-key"
export AWS_SECRET_ACCESS_KEY="your-secret-key"
export AWS_REGION="us-east-1"  # or your preferred region

# Run setup script
./setup-aws.sh
```

This script will:
- Create EC2 key pair for SSH access
- Create security group (ports 22, 3000)
- Launch c6i.xlarge instance with Nitro Enclave support
- Save configuration to `deploy-config.sh`

**Output:**
```
✅ AWS Infrastructure Setup Complete!
Instance ID: i-0abc123def456
Public IP: 54.123.45.67
Key File: nautilus-oracle-key.pem
```

### Step 1.2: Install Nitro Enclave Dependencies

SSH into the EC2 instance:

```bash
# Load config
source deploy-config.sh

# SSH into instance
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
```

On the EC2 instance, run:

```bash
# Download and run installation script
curl -O https://raw.githubusercontent.com/YOUR_REPO/nautilus-oracle/deploy/install-enclave.sh
chmod +x install-enclave.sh
./install-enclave.sh
```

**Log out and back in** for group permissions to take effect:

```bash
exit
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
```

Verify installation:

```bash
nitro-cli --version
docker --version
```

---

## Phase 2: Build and Deploy Enclave

### Step 2.1: Transfer Oracle Code

From your local machine:

```bash
cd Aletheia
source nautilus-oracle/deploy/deploy-config.sh

# Transfer oracle code to EC2
scp -i $KEY_FILE -r nautilus-oracle "ec2-user@$PUBLIC_IP:~/"
```

### Step 2.2: Build Enclave Image

SSH into EC2:

```bash
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
cd nautilus-oracle
```

Build the enclave:

```bash
# Build Docker image
make build

# Build Nitro Enclave Image (.eif)
make build-enclave
```

**Expected output:**
```
✅ Enclave built successfully!
📋 PCR values saved to build-output.txt

Measurements:
  PCR0: abc123...  (enclave image hash)
  PCR1: def456...  (kernel hash)
  PCR2: 789ghi...  (application hash)
```

**Save these PCR values** - you'll need them for on-chain registration!

```bash
# Extract PCR values to JSON
grep "PCR" build-output.txt | tee pcr-values.txt
```

### Step 2.3: Configure Environment Variables

Create `.env` file on EC2:

```bash
cd ~/nautilus-oracle
cat > .env <<EOF
OPENAI_API_KEY=sk-your-openai-api-key
WALRUS_AGGREGATOR_URL=https://aggregator.walrus-testnet.walrus.space
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=0x<your-deployed-package-id>
ORACLE_CAP_ID=0x<your-oracle-capability-id>
EOF
```

---

## Phase 3: Smart Contract Updates

### Step 3.1: Deploy Nautilus Oracle Contract

From your local machine:

```bash
cd Aletheia/contracts

# Build contracts
sui move build

# Publish updated package
sui client publish --gas-budget 500000000
```

**Save the Package ID** from the transaction output.

### Step 3.2: Register Enclave PCR Values

Using the PCR values from Step 2.2:

```bash
export PACKAGE_ID="0x..."  # From Step 3.1
export PCR0="0x..."        # From Step 2.2
export PCR1="0x..."
export PCR2="0x..."

# Create enclave registry
sui client call \
  --package $PACKAGE_ID \
  --module nautilus_oracle \
  --function create_enclave_registry \
  --args $PCR0 $PCR1 $PCR2 \
  --gas-budget 10000000
```

**Save the Enclave Registry ID** from the transaction output.

### Step 3.3: Create Attestation-Enabled Oracle

```bash
export REGISTRY_ID="0x..."  # From Step 3.2
export ENCLAVE_ADDRESS="0x..."  # Enclave's Sui address

# Create attestation oracle capability
sui client call \
  --package $PACKAGE_ID \
  --module oracle \
  --function create_attestation_oracle \
  --args <existing-oracle-cap> $ENCLAVE_ADDRESS $REGISTRY_ID \
  --gas-budget 10000000
```

---

## Phase 4: Testing and Verification

### Step 4.1: Run Enclave Locally

On EC2:

```bash
cd ~/nautilus-oracle

# Run enclave
make run-enclave
```

In another terminal, check enclave status:

```bash
nitro-cli describe-enclaves
```

Expected output:
```json
[
  {
    "EnclaveID": "i-abc123-enc456",
    "ProcessID": 1234,
    "EnclaveCID": 16,
    "NumberOfCPUs": 2,
    "CPUIDs": [1, 2],
    "MemoryMiB": 4096,
    "State": "RUNNING"
  }
]
```

### Step 4.2: Test Enclave Endpoints

```bash
# Health check
curl http://localhost:3000/health_check

# Get attestation document
curl http://localhost:3000/get_attestation | jq .

# Process resolution request (test)
curl -X POST http://localhost:3000/process_data \
  -H "Content-Type: application/json" \
  -d '{
    "market_id": "0xtest123",
    "claim": "Test claim",
    "evidence_blob_id": "test-blob-id"
  }'
```

### Step 4.3: Verify Attestation On-Chain

```bash
# Get attestation from enclave
ATTESTATION=$(curl -s http://localhost:3000/get_attestation | jq -r '.attestation_document')

# Verify on-chain
sui client call \
  --package $PACKAGE_ID \
  --module nautilus_oracle \
  --function verify_resolution_attestation \
  --args $REGISTRY_ID <market-id> <outcome> <confidence> "$ATTESTATION" <signature> \
  --gas-budget 30000000
```

### Step 4.4: End-to-End Resolution Test

1. Create a test market
2. Submit evidence to Walrus
3. Trigger resolution request
4. Enclave processes and generates attestation
5. Submit attestation on-chain
6. Verify market resolution

---

## Phase 5: Production Deployment

### Step 5.1: Secure Configuration

1. **Rotate keys**: Generate production oracle keypair
2. **Update security groups**: Restrict port 3000 to known IPs only
3. **Enable CloudWatch**: Monitor enclave health
4. **Set up alerts**: Notify on enclave failures

### Step 5.2: Start Enclave Service

Create systemd service for auto-start:

```bash
sudo tee /etc/systemd/system/nautilus-oracle.service <<EOF
[Unit]
Description=Nautilus Oracle Enclave
After=network.target docker.service

[Service]
Type=simple
User=ec2-user
WorkingDirectory=/home/ec2-user/nautilus-oracle
ExecStart=/usr/bin/make run-enclave
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable nautilus-oracle
sudo systemctl start nautilus-oracle
```

### Step 5.3: Gradual Rollout

**Hybrid Approach:**
1. Keep Node.js oracle running for existing markets
2. Use Nautilus oracle for new markets
3. Monitor performance and reliability
4. Gradually migrate existing markets
5. Retire Node.js oracle after validation

---

## Troubleshooting

### Enclave Won't Start

```bash
# Check enclave logs
nitro-cli console --enclave-id $(nitro-cli describe-enclaves | jq -r '.[0].EnclaveID')

# Common issues:
# - Insufficient memory/CPU allocated
# - Docker image not built
# - Invalid enclave configuration
```

### Attestation Verification Fails

```bash
# Verify PCR values match
sui client object $REGISTRY_ID

# Check attestation document format
curl http://localhost:3000/get_attestation | jq .

# Ensure AWS certificate chain is valid
```

### Network Connectivity Issues

```bash
# Check security group rules
aws ec2 describe-security-groups --group-ids $SECURITY_GROUP_ID

# Test from different network
curl http://$PUBLIC_IP:3000/health_check
```

---

## Cost Estimation

### AWS Costs (Monthly, 24/7 Operation)

| Component | Instance Type | Cost/Hour | Monthly Cost |
|-----------|--------------|-----------|--------------|
| EC2 Instance | c6i.xlarge | ~$0.17 | ~$122 |
| EBS Storage (100GB) | gp3 | - | ~$8 |
| Data Transfer Out (100GB) | - | - | ~$9 |
| **Total** | | | **~$140/month** |

### Additional Costs

- OpenAI API: ~$20-50/month (depends on resolution volume)
- Walrus storage: Minimal (pay-per-blob)
- Sui gas fees: ~$1-5/month

### Cost Optimization

- Use Spot Instances: Save up to 70% on EC2 costs
- Reduce enclave memory: Use 2GB instead of 4GB if sufficient
- Regional pricing: Choose cheaper AWS regions
- Reserved Instances: 1-year commitment saves ~30%

---

## Summary

You've successfully migrated to a Nautilus-based oracle with:

✅ **Hardware-isolated execution** in AWS Nitro Enclaves
✅ **Cryptographic attestations** proving correct execution
✅ **On-chain verification** for trustless operation
✅ **Production-ready deployment** with monitoring and auto-restart
✅ **Cost-effective infrastructure** (~$140/month)

### Next Steps

1. **Monitor Performance**: Track resolution times, success rates
2. **Scale Horizontally**: Add more enclave instances for high load
3. **Implement Caching**: Cache attestations to reduce verification costs
4. **Add Redundancy**: Deploy across multiple AWS regions
5. **Regular Updates**: Keep enclave software and dependencies updated

---

## Resources

- [AWS Nitro Enclaves Documentation](https://docs.aws.amazon.com/enclaves/)
- [Nautilus GitHub Repository](https://github.com/MystenLabs/nautilus)
- [Sui Documentation](https://docs.sui.io/)
- [Aletheia Documentation](../docs/)

## Support

For issues or questions:
- GitHub Issues: [Aletheia Issues](https://github.com/preyam2002/Aletheia/issues)
- Sui Discord: #nautilus channel
- AWS Support: For Nitro Enclave specific issues
