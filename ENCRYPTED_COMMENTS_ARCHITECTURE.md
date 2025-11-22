# Encrypted Comments Architecture (SEAL-based)

## Overview

Simple one-time fee model for encrypted premium comments using SEAL (Sui Encrypted Archive Layer).

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                    1. AUTHOR POSTS                          │
│                                                             │
│  Frontend:                                                  │
│  • Encrypt comment with SEAL                                │
│  • Upload to Walrus → walrus_cid                            │
│                                                             │
│  On-Chain:                                                  │
│  • Create EncryptedComment object                           │
│  • Set unlock_price (in MIST)                               │
│  • Author auto-added to purchasers                          │
└─────────────────────────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                  2. USER PURCHASES                          │
│                                                             │
│  purchase_access(payment, comment)                          │
│  • Pay unlock_price in SUI                                  │
│  • Add user to purchasers list                              │
│  • Payment goes to author's earnings                        │
└─────────────────────────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                   3. USER DECRYPTS                          │
│                                                             │
│  Frontend:                                                  │
│  • Fetch encrypted data from Walrus                         │
│  • Request decryption from SEAL key servers                 │
│                                                             │
│  SEAL Key Servers:                                          │
│  • Call seal_approve(id, comment, ctx)                      │
│  • Verify user in purchasers list                           │
│  • If approved, return derived keys                         │
│                                                             │
│  Frontend:                                                  │
│  • Decrypt comment with derived keys                        │
│  • Display plaintext                                        │
└─────────────────────────────────────────────────────────────┘
```

## Key Concepts

### SEAL Identity-Based Encryption

- **Encryption**: Data encrypted with SEAL for identity `[package_id][comment_id]`
- **Access Control**: Smart contract enforces who can decrypt via `seal_approve()`
- **Key Servers**: Verify on-chain permissions before providing decryption keys
- **No Key Storage**: Don't store individual keys—SEAL handles it!

### One-Time Fee Model

| Action | Cost | What Happens |
|--------|------|-------------|
| Post free comment | Gas only | Anyone can access |
| Post paid comment | Gas only | Set unlock_price |
| Purchase access | unlock_price | Added to purchasers list |
| Decrypt comment | Gas only | SEAL verifies access |
| Withdraw earnings | Gas only | Author gets accumulated SUI |

## Smart Contract Structure

```move
public struct EncryptedComment has key {
    id: UID,
    market_id: ID,
    author: address,
    walrus_cid: String,           // Encrypted content location
    unlock_price: u64,            // 0 = free, >0 = paid
    purchasers: VecSet<address>,  // Who has access
    earnings: Balance<SUI>,       // Accumulated payments
    created_at: u64,
}

// Purchase access (one-time fee)
public fun purchase_access(
    comment: &mut EncryptedComment,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
)

// SEAL access control (called by key servers)
entry fun seal_approve(
    id: vector<u8>,              // [package_id][comment_id]
    comment: &EncryptedComment,
    ctx: &TxContext,
)
```

## Frontend Flow

### Posting an Encrypted Comment

```typescript
import { encryptComment, postEncryptedComment } from '@/lib/encryptedComments';

// Encrypt and post
const { commentId, digest } = await postEncryptedComment(
  plaintext,
  marketId,
  unlockPrice,  // in MIST (0 for free)
  suiClient,
  signAndExecuteTransaction,
);
```

### Purchasing Access

```typescript
import { purchaseCommentAccess } from '@/lib/encryptedComments';

// Pay to access
const digest = await purchaseCommentAccess(
  commentId,
  unlockPrice,
  signAndExecuteTransaction,
);

// Wait for transaction confirmation
await suiClient.waitForTransaction({ digest });
```

### Decrypting a Comment

```typescript
import { decryptComment, checkAccess } from '@/lib/encryptedComments';

// Check if you have access
const hasAccess = await checkAccess(commentId, userAddress, suiClient);

if (hasAccess) {
  // Decrypt with SEAL
  const plaintext = await decryptComment(
    commentId,
    walrusCid,
    userAddress,
    suiClient,
  );
  console.log(plaintext);
} else {
  // Purchase access first
  await purchaseCommentAccess(commentId, unlockPrice, signAndExecute);
}
```

### Withdrawing Earnings

```typescript
import { withdrawEarnings } from '@/lib/encryptedComments';

// Author withdraws accumulated earnings
const digest = await withdrawEarnings(
  commentId,
  signAndExecuteTransaction,
);
```

## Comparison to Old Architecture

| Aspect | ❌ Old (Broken) | ✅ New (SEAL-based) |
|--------|----------------|---------------------|
| **Key Storage** | Store AES key for each purchaser | SEAL handles it automatically |
| **Key Distribution** | Manual, not implemented | SEAL key servers do it |
| **Access Control** | On-chain Table lookup | `seal_approve()` verification |
| **Decryption** | Fetch individual key from Walrus | SEAL key servers provide keys |
| **Scalability** | O(n) storage per purchaser | O(1) on-chain per comment |
| **Security** | Keys in Walrus, need fetch | Identity-based encryption |

## Why This Is Better

### 1. **No Manual Key Management**
- Don't store encrypted AES keys for each purchaser
- SEAL key servers handle key derivation automatically
- No need for backend service to encrypt keys

### 2. **Built-in Access Control**
- `seal_approve()` function enforces who can decrypt
- Key servers verify on-chain before providing keys
- Can't decrypt without being in purchasers list

### 3. **Simpler Implementation**
- No complex key distribution logic
- No Walrus storage for individual keys
- No backend service needed

### 4. **Better Scalability**
- On-chain storage: O(1) per comment
- Key derivation: handled by SEAL network
- No per-purchaser data growth

## Security Properties

✅ **Author Privacy**: Only author can encrypt content
✅ **Purchaser Privacy**: Only purchasers can decrypt
✅ **Payment Enforcement**: Must pay before access
✅ **No Refunds**: One-time purchase, no returns
✅ **Earnings Control**: Only author can withdraw
✅ **Tamper-Proof**: Content on Walrus, access on-chain

## Free vs Paid Comments

### Free Comments (unlock_price = 0)

```typescript
// Post free comment
await postEncryptedComment(
  "This is free analysis",
  marketId,
  0,  // FREE
  suiClient,
  signAndExecute,
);

// Get access (no payment)
await getFreeAccess(commentId, signAndExecute);

// Decrypt
const text = await decryptComment(commentId, walrusCid, user, suiClient);
```

### Paid Comments (unlock_price > 0)

```typescript
// Post premium comment
await postEncryptedComment(
  "This is premium alpha 🔥",
  marketId,
  1_000_000,  // 0.001 SUI
  suiClient,
  signAndExecute,
);

// Purchase access
await purchaseCommentAccess(commentId, 1_000_000, signAndExecute);

// Decrypt
const text = await decryptComment(commentId, walrusCid, user, suiClient);
```

## Migration from Old System

1. **Deploy new contract**: `encrypted_comments.move`
2. **Update frontend**: Use new `encryptedComments.ts` library
3. **Update backend indexer**: Listen for new events
4. **Deprecate old contract**: Mark as read-only
5. **Data migration**: Not needed—let old comments stay as-is

## Testing

```bash
# Test smart contract
cd contracts
sui move test

# Test frontend encryption
cd frontend
pnpm test src/lib/encryptedComments.test.ts
```

## Production Checklist

- [ ] Use threshold ≥ 2 for SEAL key servers on mainnet
- [ ] Implement proper error handling for SEAL decryption failures
- [ ] Add loading states for encryption/decryption UX
- [ ] Index events in backend for fast comment queries
- [ ] Add comment preview (first N chars) before purchase
- [ ] Implement earnings withdrawal UI for authors
- [ ] Monitor Walrus availability and add fallbacks
- [ ] Add analytics for premium comment performance

## Resources

- [SEAL Documentation](https://seal.mystenlabs.com/)
- [Sui Move Docs](https://docs.sui.io/build/move)
- [Walrus Storage](https://docs.walrus.site/)

## Example Usage

See `frontend/src/components/EncryptedCommentSection.tsx` for full UI implementation.

---

**Key Takeaway**: SEAL does the heavy lifting. We just need to:
1. Encrypt data with SEAL
2. Store encrypted data on Walrus
3. Track purchasers on-chain
4. Let SEAL verify access and handle decryption
