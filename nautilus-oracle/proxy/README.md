# Parent EC2 Proxy Service

This Node.js service runs on the parent EC2 instance and facilitates communication between external clients and the Nautilus Oracle running inside the Nitro Enclave.

## Architecture

```
External Client
      ↓
[Parent EC2 Proxy :8080]
      ↓ (vsock)
[Nitro Enclave :3000]
```

## Features

- ✅ HTTP to vsock translation
- ✅ Health monitoring
- ✅ Enclave status inspection
- ✅ Console log viewing
- ✅ Optional auto-submission to blockchain

## Installation

```bash
cd proxy
npm install
```

## Configuration

Copy `.env.example` to `.env` and configure:

```env
ENCLAVE_CID=16              # Enclave Context ID
ENCLAVE_PORT=3000           # Port inside enclave
PROXY_PORT=8080             # External port
ORACLE_BACKEND_URL=http://localhost:4001
AUTO_SUBMIT=false
```

## Usage

### Start the proxy

```bash
npm start
```

### Development mode (auto-reload)

```bash
npm run dev
```

## API Endpoints

### GET `/health`

Check proxy and enclave health.

**Response:**
```json
{
  "proxy": "healthy",
  "enclave": {
    "status": "healthy",
    "checks": [["openai", true], ["walrus", true], ["sui", true]]
  },
  "lastCheck": "2025-01-15T10:30:00.000Z"
}
```

### GET `/attestation`

Get attestation document from enclave.

**Response:**
```json
{
  "attestation_document": "base64...",
  "public_key": "base64...",
  "timestamp": 1234567890
}
```

### POST `/resolve`

Process a resolution request.

**Request:**
```json
{
  "market_id": "0xabc123...",
  "claim": "The event occurred",
  "evidence_blob_id": "walrus-blob-id"
}
```

**Response:**
```json
{
  "market_id": "0xabc123...",
  "outcome": true,
  "confidence": 0.95,
  "reasoning": "Evidence supports...",
  "attestation_document": "base64...",
  "signature": "base64...",
  "timestamp": 1234567890
}
```

### GET `/enclave/status`

Get enclave status and measurements.

**Response:**
```json
[
  {
    "EnclaveID": "i-abc-enc123",
    "ProcessID": 1234,
    "EnclaveCID": 16,
    "NumberOfCPUs": 2,
    "MemoryMiB": 4096,
    "State": "RUNNING"
  }
]
```

### GET `/enclave/logs`

Get recent enclave console logs.

**Response:**
```json
{
  "enclave_id": "i-abc-enc123",
  "logs": "Enclave console output..."
}
```

## Integration with Backend

The proxy can optionally auto-submit resolutions to the Aletheia backend:

1. Set `AUTO_SUBMIT=true` in `.env`
2. Ensure `ORACLE_BACKEND_URL` points to your backend
3. Resolutions will be automatically submitted after enclave processing

## Monitoring

The proxy performs health checks every 60 seconds and logs the results. Monitor with:

```bash
# View logs
journalctl -u nautilus-proxy -f

# Check enclave status
curl http://localhost:8080/enclave/status

# View enclave logs
curl http://localhost:8080/enclave/logs
```

## Production Deployment

Create systemd service:

```bash
sudo tee /etc/systemd/system/nautilus-proxy.service <<EOF
[Unit]
Description=Nautilus Oracle Proxy Service
After=network.target nitro-enclaves-allocator.service

[Service]
Type=simple
User=ec2-user
WorkingDirectory=/home/ec2-user/nautilus-oracle/proxy
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable nautilus-proxy
sudo systemctl start nautilus-proxy
```

## Troubleshooting

### Cannot connect to enclave

```bash
# Check enclave is running
nitro-cli describe-enclaves

# Test vsock connectivity
nitro-cli console --enclave-id <id>
```

### Proxy not starting

```bash
# Check logs
journalctl -u nautilus-proxy -n 50

# Test manually
node proxy-server.js
```

### Health check failing

```bash
# Check enclave health directly
curl http://localhost:3000/health_check  # Won't work - enclave uses vsock

# Use proxy
curl http://localhost:8080/health
```
