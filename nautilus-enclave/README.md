# Aletheia Private Market Enclave

Nautilus TEE server for privacy-preserving prediction markets on Sui.

## Architecture

```
User → SEAL Encrypt → Submit encrypted trade → Chain emits event
                                                      ↓
                                           Nautilus TEE watches
                                                      ↓
                                           TEE requests SEAL keys
                                           (proves via attestation)
                                                      ↓
                                           TEE decrypts & executes LMSR
                                           TEE tracks positions internally
                                                      ↓
                                           TEE signs state update
                                           TEE submits to chain
```

## Privacy Guarantees

| Data | Visibility |
|------|------------|
| Trade details | Private (TEE only) |
| User positions | Private (TEE only) |
| Market probability | Public (aggregate) |
| Total volume | Public (aggregate) |

## Setup

### Development

```bash
# Copy environment template
cp .env.example .env

# Edit configuration
vim .env

# Build
cargo build

# Run
cargo run
```

### Production (AWS Nitro)

1. Follow the [Nautilus deployment guide](https://docs.sui.io/concepts/cryptography/nautilus)
2. Build enclave image:
   ```bash
   nitro-cli build-enclave --docker-uri aletheia-enclave:latest --output-file enclave.eif
   ```
3. Get PCR values from build output
4. Register enclave on-chain with PCRs
5. Deploy to Nitro-enabled EC2 instance

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `SUI_RPC_URL` | Sui fullnode RPC URL | `https://fullnode.testnet.sui.io:443` |
| `PACKAGE_ID` | Deployed private_market package ID | Required |
| `RUST_LOG` | Log level | `info` |
| `ENCLAVE_PORT` | HTTP server port | `3001` |

## API Endpoints

### Health Check
```
GET /health
```

### Get Attestation (for registration)
```
GET /attestation
```

### Get Enclave Public Key
```
GET /public_key
```

### Get User Position
```
GET /position/:market_id/:user_address
```

### Request Claim Approval
```
GET /claim/:market_id/:user_address
```

### Resolve Market (Oracle)
```
POST /resolve/:market_id
Body: { "winning_outcome": 0 }
```

## Modules

- `main.rs` - Entry point, HTTP server setup
- `attestation.rs` - AWS Nitro attestation handling
- `seal.rs` - SEAL decryption client
- `lmsr.rs` - LMSR pricing engine
- `market.rs` - Position tracking (private state)
- `handlers.rs` - HTTP request handlers
- `sui_client.rs` - Sui event listener & transaction submission
- `types.rs` - Type definitions

## Security Notes

1. **Key Generation**: Ed25519 signing key is generated inside the TEE
2. **Position Privacy**: User positions never leave the enclave
3. **Attestation**: All state updates are signed and verified on-chain
4. **SEAL Integration**: TEE proves identity to SEAL key servers via attestation

## License

Apache-2.0
