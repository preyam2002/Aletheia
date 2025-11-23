# Nautilus Oracle for Aletheia

**Trustless, verifiable oracle powered by AWS Nitro Enclaves and Nautilus**

This oracle runs in a hardware-isolated Trusted Execution Environment (TEE), generating cryptographic attestations that prove correct execution. Smart contracts verify these attestations on-chain before accepting oracle resolutions.

## Features

- ✅ **Hardware Isolation**: Runs in AWS Nitro Enclave TEE
- ✅ **Cryptographic Attestations**: Proves execution integrity
- ✅ **On-Chain Verification**: Trustless resolution acceptance
- ✅ **Reproducible Builds**: Anyone can verify the enclave image
- ✅ **Production Ready**: Auto-restart, monitoring, logging

## Architecture

```
┌──────────────────────────────────┐
│   AWS Nitro Enclave              │
│                                  │
│   ┌─────────────────────┐        │
│   │  Rust Oracle        │        │
│   │                     │        │
│   │  • Fetch Evidence   │        │
│   │  • Verify with AI   │        │
│   │  • Generate Proof   │        │
│   └─────────────────────┘        │
└──────────────────────────────────┘
              ↓
    Attestation Document
              ↓
┌──────────────────────────────────┐
│   Sui Smart Contract             │
│   Verifies Attestation           │
└──────────────────────────────────┘
```

## Quick Start

### Prerequisites

- AWS account with Nitro Enclave access
- Docker installed
- Rust 1.75+
- Sui CLI
- OpenAI API key

### 1. Deploy AWS Infrastructure

```bash
cd deploy
./setup-aws.sh
```

### 2. Build Enclave

```bash
# Build Docker image
make build

# Build Nitro Enclave image
make build-enclave
```

**Save the PCR values** from the build output!

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your configuration
```

### 4. Run Enclave

```bash
make run-enclave
```

### 5. Test

```bash
# Health check
curl http://localhost:3000/health_check

# Get attestation
curl http://localhost:3000/get_attestation
```

## API Endpoints

### GET `/health_check`

Check oracle and external service connectivity.

**Response:**
```json
{
  "status": "healthy",
  "checks": [
    ["openai", true],
    ["walrus", true],
    ["sui", true]
  ]
}
```

### GET `/get_attestation`

Get AWS Nitro attestation document over the enclave's public key.

**Response:**
```json
{
  "attestation_document": "base64-encoded-cbor",
  "public_key": "base64-encoded-key",
  "timestamp": 1234567890
}
```

### POST `/process_data`

Process a resolution request and return signed result with attestation.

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
  "reasoning": "Evidence supports the claim...",
  "attestation_document": "base64-encoded",
  "signature": "base64-encoded",
  "timestamp": 1234567890
}
```

## Project Structure

```
nautilus-oracle/
├── src/
│   ├── main.rs          # HTTP server and routing
│   ├── types.rs         # Data structures
│   ├── walrus.rs        # Walrus client
│   ├── openai.rs        # OpenAI API client
│   ├── attestation.rs   # Nitro attestation generation
│   └── resolution.rs    # Sui transaction submission
├── deploy/
│   ├── setup-aws.sh     # AWS infrastructure provisioning
│   ├── install-enclave.sh  # EC2 Nitro setup
│   └── deploy-enclave.sh   # Build and deploy
├── Dockerfile           # Enclave image build
├── Makefile            # Build automation
└── Cargo.toml          # Rust dependencies
```

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `OPENAI_API_KEY` | OpenAI API key for claim verification | Yes |
| `WALRUS_AGGREGATOR_URL` | Walrus aggregator endpoint | Yes |
| `SUI_RPC_URL` | Sui RPC endpoint | Yes |
| `PACKAGE_ID` | Deployed Aletheia package ID | Yes |
| `ORACLE_CAP_ID` | Oracle capability object ID | Yes |

### Enclave Configuration

Edit `/etc/nitro_enclaves/allocator.yaml` on EC2:

```yaml
---
memory_mib: 4096  # 4GB RAM for enclave
cpu_count: 2      # 2 CPU cores for enclave
```

## Development

### Local Testing (Without Enclave)

```bash
# Run as regular Docker container
make run
```

Note: Attestation generation will fail outside a Nitro Enclave.

### Building from Source

```bash
# Install dependencies
cargo build

# Run tests
cargo test

# Build release
cargo build --release
```

### Rust Code Structure

- **Modular design**: Each component (Walrus, OpenAI, attestation) is a separate module
- **Error handling**: Uses `anyhow` for ergonomic error propagation
- **Async runtime**: Tokio for concurrent I/O operations
- **Type safety**: Strong typing with Rust's type system

## Deployment

### Production Checklist

- [ ] PCR values registered on-chain
- [ ] Environment variables configured
- [ ] Security group allows only necessary ports
- [ ] CloudWatch monitoring enabled
- [ ] Auto-restart systemd service configured
- [ ] Backup oracle available (high availability)

### Monitoring

```bash
# View enclave console logs
nitro-cli console --enclave-id $(nitro-cli describe-enclaves | jq -r '.[0].EnclaveID')

# Check enclave status
nitro-cli describe-enclaves

# System logs
journalctl -u nautilus-oracle -f
```

### Updating the Enclave

1. **Build new image**: `make build-enclave`
2. **Extract new PCRs**: Save from build output
3. **Update on-chain**: Register new PCRs in registry
4. **Deploy**: `nitro-cli terminate-enclave --all && make run-enclave`
5. **Verify**: Test health check and attestation

## Security Considerations

### Attestation Verification

The on-chain contract verifies:
1. **AWS Signature**: Attestation signed by AWS Nitro root CA
2. **PCR Values**: Enclave measurements match expected values
3. **Timestamp**: Attestation is fresh (not replayed)
4. **Public Key**: Matches registered enclave key

### Key Management

- **Enclave Key**: Generated inside TEE, never leaves
- **Oracle Sui Key**: Stored securely, used for transaction signing
- **OpenAI Key**: Passed as environment variable, not logged

### Network Security

- **No Direct Internet**: Enclave proxies through parent EC2
- **Allowed Domains**: Only OpenAI, Walrus, Sui endpoints
- **TLS Required**: All external communication encrypted

## Troubleshooting

### Common Issues

#### Enclave won't start

```bash
# Check allocator service
sudo systemctl status nitro-enclaves-allocator

# View logs
nitro-cli console --enclave-id <id>
```

#### Attestation verification fails

- Ensure PCR values match on-chain registry
- Check AWS certificate chain validity
- Verify timestamp is recent

#### Network timeouts

- Check security group allows egress HTTPS
- Verify parent EC2 can reach external APIs
- Test with `curl` from parent EC2

## Performance

### Benchmarks

- **Resolution Processing**: ~5-10 seconds
- **Attestation Generation**: ~100-200ms
- **On-Chain Verification**: ~20M gas

### Scaling

- **Horizontal**: Run multiple enclave instances behind load balancer
- **Vertical**: Increase enclave memory/CPU allocation
- **Caching**: Cache attestations for identical configurations

## Cost Optimization

- **Instance**: Use c6i.large instead of xlarge (-50% cost)
- **Spot**: Use Spot Instances for non-critical workloads (-70% cost)
- **Region**: Choose cheaper AWS regions
- **Reserved**: 1-year commitment saves ~30%

## Contributing

See main [Aletheia Contributing Guide](../CONTRIBUTING.md)

## License

Same as Aletheia main project

## Resources

- [Complete Migration Guide](../docs/NAUTILUS_MIGRATION_GUIDE.md)
- [AWS Nitro Enclaves Docs](https://docs.aws.amazon.com/enclaves/)
- [Nautilus Framework](https://github.com/MystenLabs/nautilus)
- [Sui Documentation](https://docs.sui.io/)
