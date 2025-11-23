# Nautilus Oracle - Production Deployment Quick Start

**Quick reference for deploying Nautilus Oracle to production.**

## 🚀 Quick Deployment (30 minutes)

### 1. Setup AWS Infrastructure

```bash
cd nautilus-oracle/deploy
export AWS_REGION=us-east-1
./setup-aws.sh
source deploy-config.sh
```

### 2. Install on EC2

```bash
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP
# Run install-enclave.sh
exit
ssh -i $KEY_FILE ec2-user@$PUBLIC_IP  # Re-login
```

### 3. Deploy Enclave

```bash
# From local machine
scp -i $KEY_FILE -r nautilus-oracle "ec2-user@$PUBLIC_IP:~/"

# On EC2
cd ~/nautilus-oracle
# Create .env with production values
make build
make build-enclave  # SAVE PCR VALUES!
```

### 4. Deploy Smart Contracts

```bash
cd contracts
sui client publish --gas-budget 500000000
# Save PACKAGE_ID

# Register PCR values
sui client call \
  --package $PACKAGE_ID \
  --module nautilus_oracle \
  --function create_enclave_registry \
  --args $PCR0 $PCR1 $PCR2
```

### 5. Start Services

```bash
# On EC2 - Create systemd services
sudo systemctl enable nautilus-oracle
sudo systemctl enable nautilus-proxy
sudo systemctl start nautilus-oracle
sudo systemctl start nautilus-proxy
```

### 6. Verify

```bash
curl http://$PUBLIC_IP:8080/health
```

## 📋 Required Environment Variables

### EC2 (.env)
```bash
OPENAI_API_KEY=sk-prod-...
WALRUS_AGGREGATOR_URL=https://aggregator.walrus-mainnet.walrus.space
SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
PACKAGE_ID=0x...
ORACLE_CAP_ID=0x...
```

### Backend (.env)
```bash
ORACLE_TYPE=nautilus
ORACLE_PRIVATE_KEY=<YOUR_ORACLE_PRIVATE_KEY>
NAUTILUS_PROXY_URL=https://YOUR_EC2_IP:8080
NAUTILUS_ORACLE_CAP_ID=0x...
NAUTILUS_REGISTRY_ID=0x...
```

## 🔒 Security Checklist

- [ ] Security group restricts port 8080 to backend IPs only
- [ ] SSH access restricted to your IP
- [ ] Secrets stored in AWS Secrets Manager (not .env)
- [ ] HTTPS enabled (use ALB or CloudFront)
- [ ] CloudWatch monitoring enabled
- [ ] Alerts configured

## 📊 Monitoring

```bash
# Check services
sudo systemctl status nautilus-oracle
sudo systemctl status nautilus-proxy

# View logs
sudo journalctl -u nautilus-oracle -f
sudo journalctl -u nautilus-proxy -f

# Check enclave
nitro-cli describe-enclaves
```

## 🆘 Emergency Rollback

```bash
# Stop Nautilus
sudo systemctl stop nautilus-oracle
sudo systemctl stop nautilus-proxy

# Enable traditional oracle in backend
ENABLE_TRADITIONAL_ORACLE=true
ENABLE_NAUTILUS_ORACLE=false
```

## 📚 Full Documentation

See [docs/NAUTILUS_PRODUCTION_DEPLOYMENT.md](./docs/NAUTILUS_PRODUCTION_DEPLOYMENT.md) for complete guide.

## 💰 Cost Estimate

- **EC2**: ~$122/month (c6i.xlarge)
- **Storage**: ~$8/month
- **Data Transfer**: ~$9/month
- **OpenAI**: ~$20-50/month
- **Total**: ~$160-200/month

**Optimized**: ~$80-100/month (spot instances, smaller size)

---

**Time to Production**: 4-6 hours (first deployment)
**Time to Production**: 1-2 hours (subsequent)

