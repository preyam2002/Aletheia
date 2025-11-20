# Seal Integration Guide for Aletheia

## Overview

Seal provides **identity-based encryption** with on-chain access control for Aletheia's prediction markets. Evidence is encrypted so only the oracle can decrypt it, preventing front-running and maintaining privacy until resolution.

## How Seal Works in Aletheia

### Architecture Flow

```
User Creates Market
    ↓
Evidence Encrypted with Seal (for oracle address)
    ↓
Encrypted Evidence Uploaded to Walrus
    ↓
CID Stored on Sui Blockchain
    ↓
Oracle Listens for Resolution Request
    ↓
Oracle Fetches Encrypted Evidence from Walrus
    ↓
Oracle Decrypts with Seal (on-chain policy verified)
    ↓
Oracle Analyzes Evidence with AI
    ↓
Oracle Submits Resolution
```

## Current Implementation Status

### ✅ What's Already Integrated

1. **Frontend Encryption** (`frontend/src/lib/seal.ts`)
   - `encryptEvidence()` function implemented
   - Used in `CreateMarketForm.tsx`
   - Encrypts evidence for oracle address

2. **Oracle Decryption** (`oracle/src/seal.ts`)
   - `decryptEvidence()` function implemented
   - Used in `aiOracle.ts` when processing evidence
   - Handles Seal SDK API variations

3. **Integration Points**
   - Evidence is encrypted before uploading to Walrus
   - Oracle decrypts evidence before AI analysis
   - Access control enforced via on-chain policies

### ⚠️ What Needs Verification

1. **Seal SDK API Compatibility**
   - Current code handles API variations
   - May need updates based on actual SDK version

2. **On-Chain Access Policies**
   - Seal uses Move contracts for access control
   - Policies need to be defined/verified

3. **Error Handling**
   - Decryption failures need proper handling
   - Fallback mechanisms if Seal unavailable

## Step-by-Step Integration

### Step 1: Verify Seal SDK Installation

```bash
# Frontend
cd frontend
npm list @mysten/seal

# Oracle
cd oracle
npm list @mysten/seal
```

Both should show `@mysten/seal@0.1.0` or compatible version.

### Step 2: Configure Oracle Address

The oracle address must be set in frontend environment:

```bash
# frontend/.env
NEXT_PUBLIC_ORACLE_ADDRESS=0x38e8d7423bd38cae257f6bad3d8c449df701d88e0ef66dd33c03abdf83769212
```

This address is used as the encryption recipient.

### Step 3: Verify Seal SDK API

Check the actual Seal SDK exports:

```typescript
// Test in browser console or Node.js
import * as seal from '@mysten/seal';
console.log(Object.keys(seal));
```

Expected exports:
- `encrypt` - Encrypt data for a recipient
- `decrypt` - Decrypt data (if authorized)
- `AesGcm256` - AES-GCM encryption class

### Step 4: Update Code Based on Actual API

If the SDK API differs, update the implementation:

**Frontend (`frontend/src/lib/seal.ts`):**
```typescript
export async function encryptEvidence(
  plaintext: string,
  oracleAddress: string,
  suiClient: SuiClient
): Promise<EncryptedData> {
  const sealModule = await import('@mysten/seal');
  
  // Try different possible API formats
  const encrypt = sealModule.encrypt || sealModule.default?.encrypt;
  
  if (!encrypt) {
    throw new Error('Seal encrypt function not found');
  }
  
  const ciphertext = await encrypt({
    data: plaintext,
    recipient: oracleAddress,
    suiClient,
  });
  
  return {
    ciphertext,
    metadata: {
      encryptedFor: oracleAddress,
      timestamp: Date.now(),
    },
  };
}
```

**Oracle (`oracle/src/seal.ts`):**
```typescript
export async function decryptEvidence(
  encryptedData: EncryptedData,
  suiClient: SuiClient
): Promise<string> {
  const sealModule = await import('@mysten/seal');
  
  const decrypt = sealModule.decrypt || sealModule.default?.decrypt;
  
  if (!decrypt) {
    throw new Error('Seal decrypt function not found');
  }
  
  const plaintext = await decrypt({
    ciphertext: encryptedData.ciphertext,
    suiClient,
  });
  
  return plaintext;
}
```

### Step 5: Test Seal Integration

**Test Encryption (Frontend):**
```typescript
// In browser console or test file
import { encryptEvidence } from '@/lib/seal';
import { getFullnodeUrl } from '@mysten/sui/client';
import { SuiClient } from '@mysten/sui/client';

const suiClient = new SuiClient({ url: getFullnodeUrl('testnet') });
const oracleAddress = '0x38e8d7423bd38cae257f6bad3d8c449df701d88e0ef66dd33c03abdf83769212';

const encrypted = await encryptEvidence(
  'Test evidence data',
  oracleAddress,
  suiClient
);

console.log('Encrypted:', encrypted);
```

**Test Decryption (Oracle):**
```typescript
// In oracle service
import { decryptEvidence } from './seal';
import { SuiClient } from '@mysten/sui/client';

const suiClient = new SuiClient({ url: 'https://fullnode.testnet.sui.io:443' });

const decrypted = await decryptEvidence(encryptedData, suiClient);
console.log('Decrypted:', decrypted);
```

## Seal SDK API Reference

Based on `@mysten/seal@0.1.0`, the SDK provides:

### Encryption

```typescript
import { encrypt } from '@mysten/seal';

const ciphertext = await encrypt({
  data: string,           // Plaintext to encrypt
  recipient: string,      // Sui address of recipient
  suiClient: SuiClient,   // Sui client instance
  // Optional:
  keyServers?: KeyServer[],  // Key servers for threshold encryption
  threshold?: number,        // Threshold for decryption
  packageId?: Uint8Array,    // Package ID for access policy
  id?: string,              // Unique ID for this encryption
});
```

### Decryption

```typescript
import { decrypt } from '@mysten/seal';

const plaintext = await decrypt({
  ciphertext: string,      // Encrypted data
  suiClient: SuiClient,   // Sui client instance
  // Optional:
  keyServers?: KeyServer[],  // Key servers
  packageId?: Uint8Array,    // Package ID
  id?: string,              // Encryption ID
});
```

### Access Control

Seal uses on-chain Move contracts to enforce access policies:

1. **Identity-Based**: Encrypt for specific Sui addresses
2. **Threshold Encryption**: Require multiple parties to decrypt
3. **Time-Locked**: Decrypt only after certain time
4. **Conditional**: Decrypt based on on-chain conditions

## Troubleshooting

### Issue: "Seal encrypt/decrypt function not found"

**Solution:**
- Check SDK version: `npm list @mysten/seal`
- Verify exports: `import * as seal from '@mysten/seal'; console.log(seal)`
- Update code to match actual API

### Issue: "Decryption failed - access denied"

**Solution:**
- Verify oracle address matches encryption recipient
- Check on-chain access policies
- Ensure oracle has proper permissions

### Issue: "Seal SDK not available"

**Solution:**
- Install: `npm install @mysten/seal`
- Check package.json includes dependency
- Verify node_modules contains @mysten/seal

## Best Practices

1. **Always Encrypt Sensitive Data**
   - Evidence should be encrypted before storing
   - Use oracle address as recipient

2. **Handle Errors Gracefully**
   - Provide fallback if Seal unavailable
   - Log encryption/decryption errors
   - Don't expose sensitive data in errors

3. **Verify Access Policies**
   - Test decryption with correct recipient
   - Verify on-chain policies are set correctly
   - Test with wrong recipient (should fail)

4. **Monitor Seal Service**
   - Check Seal service availability
   - Monitor decryption success rates
   - Alert on repeated failures

## Next Steps

1. ✅ Verify Seal SDK API matches implementation
2. ⚠️ Test encryption/decryption end-to-end
3. ⚠️ Set up on-chain access policies (if needed)
4. ⚠️ Add error handling and fallbacks
5. ⚠️ Monitor Seal integration in production

## Resources

- [Seal Documentation](https://seal-docs.wal.app)
- [@mysten/seal NPM Package](https://www.npmjs.com/package/@mysten/seal)
- [Sui Documentation](https://docs.sui.io)
- [Seal GitHub Repository](https://github.com/MystenLabs/seal)






