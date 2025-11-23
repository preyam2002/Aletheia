# Nautilus Oracle - Complete Production Deployment Guide

Complete step-by-step guide for deploying the Nautilus Oracle system to production on AWS.

## 📋 Table of Contents

1. [Prerequisites](#prerequisites)
2. [Pre-Deployment Checklist](#pre-deployment-checklist)
3. [Phase 1: AWS Infrastructure](#phase-1-aws-infrastructure)
4. [Phase 2: Enclave Build & Deployment](#phase-2-enclave-build--deployment)
5. [Phase 3: Smart Contract Deployment](#phase-3-smart-contract-deployment)
6. [Phase 4: Proxy Service Setup](#phase-4-proxy-service-setup)
7. [Phase 5: Monitoring & Alerts](#phase-5-monitoring--alerts)
8. [Phase 6: Security Hardening](#phase-6-security-hardening)
9. [Phase 7: Production Verification](#phase-7-production-verification)
10. [Phase 8: Gradual Rollout](#phase-8-gradual-rollout)
11. [Troubleshooting](#troubleshooting)
12. [Rollback Procedures](#rollback-procedures)

---

## Prerequisites

### Required Accounts & Services

- ✅ AWS account with EC2 permissions
- ✅ Sui wallet with mainnet SUI (for gas)
- ✅ OpenAI API key (production tier)
- ✅ Access to Walrus (mainnet)
- ✅ Domain name (optional, for production API)

### Required Tools

- ✅ AWS CLI configured (`aws configure`)
- ✅ Sui CLI installed and configured
- ✅ SSH client
- ✅ Docker (for local testing)
- ✅ Git

### Required Knowledge

- Basic AWS EC2 operations
- SSH and Linux command line
- Sui blockchain operations
- Systemd service management

### Budget Estimate

- **EC2 Instance**: ~$122/month (c6i.xlarge, 24/7)
- **EBS Storage**: ~$8/month (100GB)
- **Data Transfer**: ~$9/month
- **OpenAI API**: ~$20-50/month (variable)
- **Total**: ~$160-200/month

---

## Pre-Deployment Checklist

### Code Readiness

- [ ] All tests passing (`cargo test`, `npm test`)
- [ ] Code reviewed and approved
- [ ] Version tagged in Git
- [ ] Documentation updated
- [ ] No hardcoded secrets in code

### Configuration Readiness

- [ ] Production environment variables documented
- [ ] API keys secured (use AWS Secrets Manager)
- [ ] Network configuration planned
- [ ] Security groups configured
- [ ] Backup strategy defined

### Smart Contract Readiness

- [ ] Contracts tested on testnet
- [ ] Contracts audited (if required)
- [ ] Package ID ready for mainnet
- [ ] Treasury IDs documented
- [ ] Oracle capability IDs ready

---

## Phase 1: AWS Infrastructure

### Step 1.1: Configure AWS Credentials

```bash
# Set AWS credentials
export AWS_ACCESS_KEY_ID="your-production-access-key"
export AWS_SECRET_ACCESS_KEY="your-production-secret-key"
export AWS_REGION="us-east-1"  # Choose your region

# Verify credentials
aws sts get-caller-identity
```

### Step 1.2: Provision EC2 Instance

```bash
cd nautilus-oracle/deploy

# Run setup script
./setup-aws.sh
```

**What this does:**

- Creates EC2 key pair for SSH access
- Creates security group with ports 22 (SSH) and 8080 (Proxy)
- Launches c6i.xlarge instance with Nitro Enclave support
- Saves configuration to `deploy-config.sh`

**Output:**

```
✅ AWS Infrastructure Setup Complete!
Instance ID: i-0abc123def456
Public IP: 54.123.45.67
Key File: nautilus-oracle-key.pem
```

**Save these values!**

### Step 1.3: Secure Security Group (Production)

**IMPORTANT**: The default script opens ports to `0.0.0.0/0`. For production, restrict access:

```bash
source deploy-config.sh

# Remove public access to port 8080
aws ec2 revoke-security-group-ingress \
    --group-id $SECURITY_GROUP_ID \
    --protocol tcp \
    --port 8080 \
    --cidr 0.0.0.0/0 \
    --region $AWS_REGION

# Add restricted access (only from your backend IPs)
aws ec2 authorize-security-group-ingress \
    --group-id $SECURITY_GROUP_ID \
    --protocol tcp \
    --port 8080 \
    --cidr YOUR_BACKEND_IP/32 \
    --region $AWS_REGION

# Keep SSH restricted to your IP
aws ec2 revoke-security-group-ingress \
    --group-id $SECURITY_GROUP_ID \
    --protocol tcp \
    --port 22 \
    --cidr 0.0.0.0/0 \
    --region $AWS_REGION

aws ec2 authorize-security-group-ingress \
    --group-id $SECURITY_GROUP_ID \
    --protocol tcp \
    --port 22 \
    --cidr YOUR_IP/32 \
    --region $AWS_REGION
```

### Step 1.4: Install Nitro Enclave Dependencies

SSH into the EC2 instance:

```bash
source deploy-config.sh
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
```

On the EC2 instance:

```bash
# Download installation script
cd ~
curl -O https://raw.githubusercontent.com/YOUR_REPO/nautilus-oracle/deploy/install-enclave.sh
chmod +x install-enclave.sh
./install-enclave.sh
```

**Log out and back in** for group permissions:

```bash
exit
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
```

Verify installation:

```bash
nitro-cli --version
docker --version
rustc --version
```

---

## Phase 2: Enclave Build & Deployment

### Step 2.1: Transfer Oracle Code

From your local machine:

```bash
source deploy-config.sh

# Transfer oracle code
scp -i $KEY_FILE -r nautilus-oracle "ec2-user@$PUBLIC_IP:~/"
```

### Step 2.2: Configure Environment Variables

On EC2, create production `.env` file:

```bash
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
cd ~/nautilus-oracle

# Create .env file
cat > .env <<EOF
OPENAI_API_KEY=sk-prod-your-key-here
WALRUS_AGGREGATOR_URL=https://aggregator.walrus-mainnet.walrus.space
SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
PACKAGE_ID=0x<your-mainnet-package-id>
ORACLE_CAP_ID=0x<your-oracle-cap-id>
EOF

# Secure the file
chmod 600 .env
```

**Better**: Use AWS Secrets Manager for production:

```bash
# Store secrets in AWS Secrets Manager
aws secretsmanager create-secret \
    --name nautilus-oracle/production \
    --secret-string '{
        "OPENAI_API_KEY": "sk-prod-...",
        "WALRUS_AGGREGATOR_URL": "https://...",
        "SUI_RPC_URL": "https://...",
        "PACKAGE_ID": "0x...",
        "ORACLE_CAP_ID": "0x..."
    }'

# Grant EC2 instance access
aws iam attach-role-policy \
    --role-name nautilus-oracle-role \
    --policy-arn arn:aws:iam::aws:policy/SecretsManagerReadWrite
```

### Step 2.3: Build Enclave Image

On EC2:

```bash
cd ~/nautilus-oracle

# Build Docker image
make build

# Build Nitro Enclave image
make build-enclave
```

**CRITICAL**: Save the PCR values from the output!

```
PCR0: 0xabc123...  (enclave image hash)
PCR1: 0xdef456...  (kernel hash)
PCR2: 0x789ghi...  (application hash)
```

Download PCR values to your local machine:

```bash
# From local machine
source deploy-config.sh
scp -i $KEY_FILE "ec2-user@$PUBLIC_IP:~/nautilus-oracle/pcr-values.json" ./
```

### Step 2.4: Test Enclave Locally

On EC2:

```bash
# Run enclave
make run-enclave

# In another terminal, check status
nitro-cli describe-enclaves

# Test health endpoint (from EC2)
curl http://localhost:3000/health_check
```

---

## Phase 3: Smart Contract Deployment

### Step 3.1: Deploy Contracts to Mainnet

**⚠️ WARNING**: This is irreversible on mainnet. Test thoroughly on testnet first!

```bash
cd contracts

# Build contracts
sui move build

# Deploy to mainnet
sui client publish --gas-budget 500000000
```

**Save the Package ID** from the transaction output.

### Step 3.2: Register Enclave PCR Values

Using the PCR values from Phase 2.3:

```bash
export PACKAGE_ID="0x..."  # From Step 3.1
export PCR0="0x..."         # From Phase 2.3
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

**Save the Registry ID** from the transaction output.

### Step 3.3: Create Attestation Oracle Capability

```bash
export REGISTRY_ID="0x..."  # From Step 3.2
export ENCLAVE_ADDRESS="0x..."  # Enclave's Sui address (from attestation)

# Create attestation oracle
sui client call \
    --package $PACKAGE_ID \
    --module oracle \
    --function create_attestation_oracle \
    --args <existing-oracle-cap> $ENCLAVE_ADDRESS $REGISTRY_ID \
    --gas-budget 10000000
```

**Save the Oracle Capability ID**.

---

## Phase 4: Proxy Service Setup

### Step 4.1: Install Proxy Dependencies

On EC2:

```bash
cd ~/nautilus-oracle/proxy
npm install --production
```

### Step 4.2: Configure Proxy

```bash
cat > .env <<EOF
ENCLAVE_CID=16
ENCLAVE_PORT=3000
PROXY_PORT=8080
ORACLE_BACKEND_URL=https://api.yourdomain.com
AUTO_SUBMIT=false
NODE_ENV=production
EOF
```

### Step 4.3: Create Systemd Service

```bash
sudo tee /etc/systemd/system/nautilus-proxy.service <<EOF
[Unit]
Description=Nautilus Oracle Proxy Service
After=network.target nitro-enclaves-allocator.service

[Service]
Type=simple
User=ec2-user
WorkingDirectory=/home/ec2-user/nautilus-oracle/proxy
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable nautilus-proxy
sudo systemctl start nautilus-proxy

# Check status
sudo systemctl status nautilus-proxy
```

### Step 4.4: Create Enclave Systemd Service

```bash
sudo tee /etc/systemd/system/nautilus-oracle.service <<EOF
[Unit]
Description=Nautilus Oracle Enclave
After=network.target docker.service nitro-enclaves-allocator.service

[Service]
Type=simple
User=ec2-user
WorkingDirectory=/home/ec2-user/nautilus-oracle
ExecStart=/usr/bin/make run-enclave
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable nautilus-oracle
sudo systemctl start nautilus-oracle

# Check status
sudo systemctl status nautilus-oracle
```

---

## Phase 5: Monitoring & Alerts

### Step 5.1: Setup CloudWatch Monitoring

On EC2:

```bash
cd ~/nautilus-oracle/monitoring
./setup-monitoring.sh
```

This sets up:

- CloudWatch agent for metrics
- SNS topic for alerts
- CloudWatch alarms (CPU, memory)
- Health check cron job

### Step 5.2: Configure Alerts

```bash
# Subscribe to SNS topic
aws sns subscribe \
    --topic-arn arn:aws:sns:us-east-1:ACCOUNT:nautilus-oracle-alerts \
    --protocol email \
    --notification-endpoint your-email@example.com
```

### Step 5.3: Setup Health Check Script

The health check runs every 5 minutes via cron. View logs:

```bash
tail -f /var/log/nautilus-health.log
```

---

## Phase 6: Security Hardening

### Step 6.1: Restrict Network Access

Already done in Phase 1.3, but verify:

```bash
aws ec2 describe-security-groups --group-ids $SECURITY_GROUP_ID
```

### Step 6.2: Enable AWS WAF (Optional)

If using Application Load Balancer:

```bash
# Create WAF rules to block malicious requests
aws wafv2 create-web-acl \
    --name nautilus-oracle-waf \
    --scope REGIONAL \
    --default-action Allow={} \
    --rules file://waf-rules.json
```

### Step 6.3: Rotate Keys

Generate new production keys:

```bash
# Generate new Sui keypair
sui client new-address ed25519

# Update .env with new key
# Update on-chain oracle capability
```

### Step 6.4: Enable Logging

```bash
# Enable CloudWatch Logs
sudo systemctl enable amazon-cloudwatch-agent
sudo systemctl start amazon-cloudwatch-agent

# View logs
aws logs tail /nautilus/oracle --follow
```

---

## Phase 7: Production Verification

### Step 7.1: Health Checks

```bash
# From your local machine
curl https://YOUR_EC2_IP:8080/health

# Expected response:
{
  "proxy": "healthy",
  "enclave": {
    "status": "healthy",
    "checks": [["openai", true], ["walrus", true], ["sui", true]]
  }
}
```

### Step 7.2: Attestation Test

```bash
curl https://YOUR_EC2_IP:8080/attestation

# Should return attestation document
```

### Step 7.3: End-to-End Test

Run the E2E test suite:

```bash
cd e2e

# Set production environment variables
export SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
export PACKAGE_ID=<mainnet-package-id>
export NAUTILUS_PROXY_URL=https://YOUR_EC2_IP:8080
export NAUTILUS_ORACLE_CAP_ID=<oracle-cap-id>
export NAUTILUS_REGISTRY_ID=<registry-id>
export ORACLE_PRIVATE_KEY=<production-key>
export PROTOCOL_TREASURY_ID=<treasury-id>

# Run test
npm test -- nautilus-oracle.e2e.test.ts
```

### Step 7.4: Monitor First Resolution

Watch the logs during first production resolution:

```bash
# On EC2
sudo journalctl -u nautilus-oracle -f
sudo journalctl -u nautilus-proxy -f
```

---

## Phase 8: Gradual Rollout

### Step 8.1: Hybrid Mode

Keep both oracles running initially:

```bash
# In backend .env
ENABLE_NAUTILUS_ORACLE=true
NAUTILUS_HYBRID_MODE=true
NAUTILUS_PROXY_URL=https://YOUR_EC2_IP:8080
```

### Step 8.2: Monitor Comparison

Compare results between traditional and Nautilus oracles:

```bash
# Backend will log comparisons
# Monitor for disagreements
```

### Step 8.3: Gradual Migration

1. **Week 1**: 10% of new markets use Nautilus
2. **Week 2**: 50% of new markets
3. **Week 3**: 100% of new markets
4. **Week 4**: Migrate existing markets
5. **Week 5**: Retire traditional oracle

### Step 8.4: Full Cutover

Once confident:

```bash
# Disable traditional oracle
ENABLE_TRADITIONAL_ORACLE=false
ENABLE_NAUTILUS_ORACLE=true
NAUTILUS_HYBRID_MODE=false
```

---

## Troubleshooting

### Enclave Won't Start

```bash
# Check allocator service
sudo systemctl status nitro-enclaves-allocator

# Check enclave logs
nitro-cli console --enclave-id $(nitro-cli describe-enclaves | jq -r '.[0].EnclaveID')

# Check system logs
sudo journalctl -u nautilus-oracle -n 100
```

### Proxy Connection Issues

```bash
# Check proxy service
sudo systemctl status nautilus-proxy

# Check vsock connectivity
nitro-cli describe-enclaves

# Test from EC2
curl http://localhost:8080/health
```

### Attestation Verification Fails

```bash
# Verify PCR values match on-chain
sui client object $REGISTRY_ID

# Check attestation format
curl http://localhost:8080/attestation | jq .

# Verify AWS certificate chain
```

### High Resource Usage

```bash
# Check resource usage
htop

# Adjust enclave allocation
sudo nano /etc/nitro_enclaves/allocator.yaml
# Reduce memory_mib or cpu_count
sudo systemctl restart nitro-enclaves-allocator
```

---

## Rollback Procedures

### Emergency Rollback

If critical issues occur:

```bash
# 1. Stop Nautilus oracle
sudo systemctl stop nautilus-oracle
sudo systemctl stop nautilus-proxy

# 2. Re-enable traditional oracle
# In backend .env:
ORACLE_TYPE=backend

# 3. Restart backend
pm2 restart backend

# 4. Verify traditional oracle working
curl https://api.yourdomain.com/health
```

### Gradual Rollback

```bash
# Reduce Nautilus usage
NAUTILUS_HYBRID_MODE=true
NAUTILUS_USAGE_PERCENTAGE=10  # Only 10% of markets
```

### Full Rollback

```bash
# Terminate EC2 instance (if needed)
aws ec2 terminate-instances --instance-ids $INSTANCE_ID

# Update contracts to disable attestation requirement
# (Requires contract upgrade)
```

---

## Post-Deployment Checklist

### Day 1

- [ ] Monitor health checks every hour
- [ ] Check CloudWatch alarms
- [ ] Verify first resolution succeeds
- [ ] Check error rates
- [ ] Monitor gas costs

### Week 1

- [ ] Review daily metrics
- [ ] Compare oracle results
- [ ] Check resolution latency
- [ ] Monitor costs
- [ ] Review logs for errors

### Month 1

- [ ] Performance review
- [ ] Cost optimization
- [ ] Security audit
- [ ] Documentation updates
- [ ] Team training

---

## Production Configuration Summary

### Environment Variables (EC2)

```bash
# nautilus-oracle/.env
OPENAI_API_KEY=sk-prod-...
WALRUS_AGGREGATOR_URL=https://aggregator.walrus-mainnet.walrus.space
SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
PACKAGE_ID=0x...
ORACLE_CAP_ID=0x...
```

### Environment Variables (Backend)

```bash
# backend/.env
ORACLE_TYPE=nautilus
ORACLE_PRIVATE_KEY=<YOUR_ORACLE_PRIVATE_KEY>
NAUTILUS_PROXY_URL=https://YOUR_EC2_IP:8080
NAUTILUS_ORACLE_CAP_ID=0x...
NAUTILUS_REGISTRY_ID=0x...
SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
PACKAGE_ID=0x...
```

### Systemd Services

- `nautilus-oracle.service` - Enclave service
- `nautilus-proxy.service` - Proxy service
- `nitro-enclaves-allocator.service` - Enclave allocator
- `amazon-cloudwatch-agent.service` - Monitoring

---

## Cost Optimization

### Current Setup

- **EC2**: c6i.xlarge (~$122/month)
- **Total**: ~$160-200/month

### Optimization Options

1. **Use Spot Instances**: Save 70% (~$37/month)
2. **Smaller Instance**: c6i.large (~$61/month)
3. **Reserved Instance**: 1-year commitment (~$85/month)
4. **Regional Pricing**: Choose cheaper regions

**Best Case**: ~$80-100/month with optimizations

---

## Support & Resources

### Documentation

- [Migration Guide](./NAUTILUS_MIGRATION_GUIDE.md)
- [Testing Guide](./NAUTILUS_TESTING_GUIDE.md)
- [Implementation Summary](../NAUTILUS_IMPLEMENTATION_SUMMARY.md)

### External Resources

- [AWS Nitro Enclaves Docs](https://docs.aws.amazon.com/enclaves/)
- [Nautilus Framework](https://github.com/MystenLabs/nautilus)
- [Sui Documentation](https://docs.sui.io/)

### Emergency Contacts

- AWS Support: [console.aws.amazon.com/support](https://console.aws.amazon.com/support)
- Sui Discord: #nautilus channel
- GitHub Issues: [Your repo issues]

---

## Success Criteria

✅ **Deployment Successful When:**

- Health checks passing
- Attestations generating correctly
- On-chain verification working
- First resolution completed
- Monitoring active
- Alerts configured
- Documentation updated

**Estimated Deployment Time**: 4-6 hours (first time)
**Estimated Deployment Time**: 1-2 hours (subsequent deployments)

---

**Ready to deploy? Start with Phase 1!** 🚀
