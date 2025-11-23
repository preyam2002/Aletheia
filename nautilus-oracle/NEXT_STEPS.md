# Next Steps After Nautilus Server is Running

## ✅ What You've Completed

1. ✅ Enclave is built and running
2. ✅ Nautilus server is running inside the enclave
3. ✅ Server is listening on VSOCK port 3000

## 📋 What You Need to Do Next

### Step 1: Set Up VSOCK Proxy (Required)

The enclave listens on VSOCK, but you need to access it from the parent EC2 instance via TCP.

**Option A: Using socat (Recommended)**

```bash
# Install socat if not already installed
sudo yum install -y socat

# Get the enclave CID
ENCLAVE_CID=$(nitro-cli describe-enclaves | jq -r '.[0].EnclaveCID')

# Start socat bridge (runs in foreground - use screen/tmux or systemd)
sudo socat TCP-LISTEN:3001,reuseaddr,fork VSOCK-CONNECT:$ENCLAVE_CID:3000
```

**Option B: Create systemd service (Production)**

```bash
# Create systemd service file
sudo tee /etc/systemd/system/nautilus-socat-bridge.service > /dev/null <<EOF
[Unit]
Description=Nautilus Oracle VSOCK Bridge
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/socat TCP-LISTEN:3001,reuseaddr,fork VSOCK-CONNECT:16:3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# Enable and start the service
sudo systemctl daemon-reload
sudo systemctl enable nautilus-socat-bridge
sudo systemctl start nautilus-socat-bridge

# Check status
sudo systemctl status nautilus-socat-bridge
```

**Test the bridge:**
```bash
curl http://localhost:3001/health_check
```

### Step 2: Set Up Proxy Service (Optional but Recommended)

The proxy service provides additional features like health monitoring and easier integration.

```bash
cd ~/Aletheia/nautilus-oracle/proxy

# Install dependencies
npm install

# Create .env file
cat > .env <<EOF
ENCLAVE_CID=16
ENCLAVE_PORT=3000
PROXY_PORT=8080
ORACLE_BACKEND_URL=http://localhost:4001
AUTO_SUBMIT=false
EOF

# Start proxy (or use PM2/systemd for production)
npm start
```

**Test the proxy:**
```bash
curl http://localhost:8080/health
```

### Step 3: Extract PCR Values (Required for On-Chain Registration)

```bash
# Extract PCR values from build output
cd ~/Aletheia/nautilus-oracle
grep -E "PCR[0-9]" build-output.txt

# Or get them from the enclave
nitro-cli describe-enclaves | jq '.[0].Measurements'
```

**Save these values** - you'll need them for on-chain registration.

### Step 4: Register Enclave On-Chain (Required)

The enclave needs to be registered on-chain with its PCR values and public key.

**Get the attestation document:**
```bash
# Via socat bridge
curl http://localhost:3001/get_attestation | jq

# Or via proxy
curl http://localhost:8080/attestation | jq
```

**Extract the public key** from the attestation document.

**Register using the backend API** (if configured):
```bash
curl -X POST http://localhost:4001/api/nautilus/admin/create-registry \
  -H "Content-Type: application/json" \
  -d '{
    "pcr0": "YOUR_PCR0_VALUE",
    "pcr1": "YOUR_PCR1_VALUE",
    "pcr2": "YOUR_PCR2_VALUE"
  }'
```

**Or register manually** using Sui CLI:
```bash
# See contracts/sources/nautilus_oracle.move for the function signature
sui client call \
  --package $PACKAGE_ID \
  --module nautilus_oracle \
  --function create_enclave_registry \
  --args $ADMIN_CAP_ID $PCR0 $PCR1 $PCR2 \
  --gas-budget 10000000
```

### Step 5: Configure Backend Service (Required)

The backend needs to know how to connect to the Nautilus oracle.

**Add to backend `.env` file:**
```bash
# Oracle type
ORACLE_TYPE=nautilus

# Nautilus configuration
NAUTILUS_PROXY_URL=http://localhost:8080  # Or http://localhost:3001 if using socat directly
NAUTILUS_ORACLE_CAP_ID=0x...  # Your oracle capability ID
NAUTILUS_REGISTRY_ID=0x...    # Registry ID from Step 4
NAUTILUS_ADMIN_CAP_ID=0x...   # Admin capability (for admin operations)

# Oracle private key (for signing transactions)
ORACLE_PRIVATE_KEY=0x...  # Your oracle private key
```

**Restart the backend:**
```bash
cd ~/Aletheia/backend
npm run dev  # or your production command
```

**Verify backend can connect:**
```bash
# Check health
curl http://localhost:4001/api/nautilus/health

# Get attestation
curl http://localhost:4001/api/nautilus/attestation
```

### Step 6: Test End-to-End Resolution

**Create a test market** (if you have the frontend running):
1. Go to your frontend
2. Create a market
3. Wait for it to expire or trigger early resolution

**Or test manually:**
```bash
# Via proxy
curl -X POST http://localhost:8080/resolve \
  -H "Content-Type: application/json" \
  -d '{
    "market_id": "0x...",
    "claim": "The event occurred",
    "evidence_blob_id": "walrus-blob-id"
  }'

# Via backend API
curl -X POST http://localhost:4001/api/nautilus/resolve-and-submit \
  -H "Content-Type: application/json" \
  -d '{
    "marketId": "0x...",
    "claim": "The event occurred",
    "evidenceBlobId": "walrus-blob-id"
  }'
```

### Step 7: Monitor and Verify

**Check enclave logs:**
```bash
ENCLAVE_ID=$(nitro-cli describe-enclaves | jq -r '.[0].EnclaveID')
sudo nitro-cli console --enclave-id $ENCLAVE_ID
```

**Check backend logs:**
```bash
# Look for Nautilus oracle initialization
tail -f backend/logs/*.log | grep -i nautilus
```

**Check proxy logs:**
```bash
# If using proxy service
tail -f proxy/logs/*.log
```

## 🔍 Verification Checklist

- [ ] VSOCK proxy is running (socat or systemd service)
- [ ] Can access enclave via `curl http://localhost:3001/health_check`
- [ ] Proxy service is running (if using) - `curl http://localhost:8080/health`
- [ ] PCR values extracted and saved
- [ ] Enclave registered on-chain with PCR values
- [ ] Backend `.env` configured with Nautilus settings
- [ ] Backend can connect to proxy: `curl http://localhost:4001/api/nautilus/health`
- [ ] Test resolution works end-to-end

## 🚨 Troubleshooting

### Enclave not accessible
- Check VSOCK proxy is running: `sudo systemctl status nautilus-socat-bridge`
- Verify enclave CID: `nitro-cli describe-enclaves | jq '.[0].EnclaveCID'`
- Check enclave logs for errors

### Backend can't connect
- Verify `NAUTILUS_PROXY_URL` is correct
- Check proxy is running on the expected port
- Verify network connectivity between backend and proxy

### Resolution fails
- Check enclave logs for errors
- Verify evidence blob ID is valid
- Check OpenAI API key is working
- Verify Walrus aggregator URL is correct

## 📚 Additional Resources

- Proxy README: `nautilus-oracle/proxy/README.md`
- Integration docs: `docs/NAUTILUS_INTEGRATION.md`
- Backend service: `backend/src/services/nautilusOracleService.ts`

