# Deployment Script Update - Next.js Environment Variables

## Summary

Updated the `scripts/deploy.sh` script to automatically configure all required Next.js environment variables in `frontend/.env.local` during contract deployment.

## Changes Made

### 1. Network Detection
The script now automatically detects the active Sui network (testnet/mainnet) and configures appropriate URLs:
- `NEXT_PUBLIC_SUI_NETWORK`
- `NEXT_PUBLIC_SUI_RPC_URL`
- `NEXT_PUBLIC_WALRUS_PUBLISHER`
- `NEXT_PUBLIC_WALRUS_AGGREGATOR`

### 2. Treasury ID Extraction
Added extraction of the `ProtocolTreasury` object ID from deployment output:
- Looks for shared objects first
- Falls back to created objects if not found
- Sets `NEXT_PUBLIC_TREASURY_ID` in frontend/.env.local

### 3. Complete Environment Variable Setup
The deploy script now sets all required environment variables across multiple files:

#### Root `.env`
```bash
PACKAGE_ID=<deployed_package_id>
SUI_NETWORK=testnet|mainnet
SUI_RPC_URL=<network_rpc_url>
WALRUS_PUBLISHER=<walrus_publisher_url>
WALRUS_AGGREGATOR=<walrus_aggregator_url>
COMMENT_REGISTRY_ID=<comment_registry_id>
TREASURY_ID=<treasury_id>
```

#### `frontend/.env.local`
```bash
NEXT_PUBLIC_PACKAGE_ID=<deployed_package_id>
NEXT_PUBLIC_SUI_NETWORK=testnet|mainnet
NEXT_PUBLIC_SUI_RPC_URL=<network_rpc_url>
NEXT_PUBLIC_API_URL=http://localhost:4001
NEXT_PUBLIC_WALRUS_PUBLISHER=<walrus_publisher_url>
NEXT_PUBLIC_WALRUS_AGGREGATOR=<walrus_aggregator_url>
NEXT_PUBLIC_COMMENT_REGISTRY_ID=<comment_registry_id>
NEXT_PUBLIC_TREASURY_ID=<treasury_id>
```

#### `oracle/.env`
```bash
PACKAGE_ID=<deployed_package_id>
```

### 5. Enhanced Output
The deployment summary now shows:
- All environment variables that were set
- Links to view objects on Sui Explorer (with correct network)
- Clear warnings if optional objects weren't found

## Environment Variables Reference

### Required by Frontend

| Variable | Purpose | Source |
|----------|---------|--------|
| `NEXT_PUBLIC_PACKAGE_ID` | Main contract package | Deployment output |
| `NEXT_PUBLIC_SUI_NETWORK` | Network (testnet/mainnet) | Active Sui client config |
| `NEXT_PUBLIC_SUI_RPC_URL` | RPC endpoint | Network-specific URL |
| `NEXT_PUBLIC_API_URL` | Backend API URL | Default: http://localhost:4001 |
| `NEXT_PUBLIC_WALRUS_PUBLISHER` | Walrus upload endpoint | Network-specific URL |
| `NEXT_PUBLIC_WALRUS_AGGREGATOR` | Walrus download endpoint | Network-specific URL |
| `NEXT_PUBLIC_COMMENT_REGISTRY_ID` | Comment system registry | Deployment output (optional) |
| `NEXT_PUBLIC_TREASURY_ID` | Protocol treasury | Deployment output (optional) |
| `NEXT_PUBLIC_ORACLE_ADDRESS` | Oracle wallet address | Derived from private key (optional) |

### Usage in Code

These variables are used throughout the frontend:
- **suiClient.ts**: Network and RPC configuration
- **walrus.ts**: Walrus storage endpoints
- **CommentSection.tsx**: Comment system interactions
- **LMSRMarketCard.tsx**: Market trading and treasury
- **MarketCard.tsx**: Market display and interactions
- **providers.tsx**: Sui wallet provider configuration

## Running the Updated Script

```bash
# From project root
./scripts/deploy.sh
```

The script will:
1. Build contracts
2. Deploy to active Sui network
3. Extract all object IDs
4. Update environment files automatically
5. Display comprehensive deployment summary

## Compatibility

This update brings `deploy.sh` in line with the more comprehensive `deploy-and-run.sh` script, ensuring consistent environment configuration across both deployment workflows.

## Next Steps

After running the deployment script:
1. Verify all environment variables in `frontend/.env.local`
2. Start the frontend: `cd frontend && npm run dev`
3. The app will automatically use the deployed contracts

## Example: Root `.env` File After Deployment

After running `./scripts/deploy.sh`, your root `.env` file will contain:

```bash
# Aletheia Root Environment Configuration
PACKAGE_ID=0x1234567890abcdef...
SUI_NETWORK=testnet
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space
COMMENT_REGISTRY_ID=0xabcdef1234567890...
TREASURY_ID=0xfedcba0987654321...
```

These variables can be used by:
- Backend services
- Scripts and utilities
- CI/CD pipelines
- Other services that need contract information

## Notes

- The script creates environment files if they don't exist
- Existing values are updated in place
- Network is auto-detected from `sui client active-env`
- Treasury and Comment Registry IDs are optional but recommended
- All three environment files (`.env`, `frontend/.env.local`, `oracle/.env`) are updated automatically

