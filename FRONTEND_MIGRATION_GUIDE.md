# Frontend Integration Migration Guide

## Overview

The frontend `CommentSection.tsx` component needs to be updated to use the new SEAL-based `encryptedComments.ts` library instead of the old `commentEncryption.ts` (which has been removed).

## Key Changes

### Old Library (REMOVED)
```typescript
import {
  encryptComment,
  decryptComment,
  encryptKeyForPurchaser,
  EncryptedComment,
} from "@/lib/commentEncryption";
```

### New Library
```typescript
import {
  postEncryptedComment,
  purchaseCommentAccess,
  decryptComment,
  checkAccess,
  withdrawEarnings,
} from "@/lib/encryptedComments";
```

## Migration Steps

### 1. Update Imports

**Remove:**
- `encryptComment` (use `postEncryptedComment` instead)
- `encryptKeyForPurchaser` (SEAL handles this automatically)
- Old `EncryptedComment` interface

**Add:**
- `postEncryptedComment` - Encrypts and posts comment in one call
- `purchaseCommentAccess` - Buy access to premium comment
- `decryptComment` - Decrypt with SEAL (simplified API)
- `checkAccess` - Check if user has access
- `withdrawEarnings` - Author withdrawal function

### 2. Update Comment Posting Flow

#### Old Flow (BROKEN)
```typescript
// Step 1: Encrypt locally
const { encrypted, aesKey } = await encryptComment(
  commentText,
  currentUser.address
);

// Step 2: Upload to Walrus
const walrusCid = await uploadToWalrus(encrypted);

// Step 3: Manually encrypt key for author
const sealEncryptedKey = await encryptKeyForPurchaser(
  aesKey,
  currentUser.address
);

// Step 4: Post to blockchain
const tx = new Transaction();
tx.moveCall({
  target: `${PACKAGE_ID}::comments::post_encrypted_comment`,
  arguments: [marketId, walrusCid, unlockPrice, ...],
});

// Step 5: Manually store author key (requires backend call)
await fetch('/api/comments/store-key', { ... });
```

#### New Flow (SIMPLE)
```typescript
// All-in-one: Encrypt, upload, post, SEAL handles keys
const { commentId, digest } = await postEncryptedComment(
  commentText,           // Plain text
  marketId,              // Market ID
  unlockPrice,           // Price in MIST
  suiClient,
  signAndExecuteTransaction,
);

// Done! SEAL handles all key management automatically
```

### 3. Update Purchase Flow

#### Old Flow
```typescript
// Step 1: Purchase on-chain
const tx = new Transaction();
tx.moveCall({
  target: `${PACKAGE_ID}::comments::purchase_comment_access`,
  arguments: [commentId, payment],
});
await signAndExecute(tx);

// Step 2: Wait for backend to encrypt key (BROKEN - not implemented)
// ... backend was supposed to call encryptKeyForPurchaser ...
// ... but this was never implemented ...

// Step 3: Can't decrypt because no key! 😢
```

#### New Flow
```typescript
// Step 1: Purchase access
await purchaseCommentAccess(
  commentId,
  unlockPrice,
  signAndExecuteTransaction,
);

// Step 2: Decrypt immediately
// SEAL key servers verify on-chain payment and provide keys
const plaintext = await decryptComment(
  commentId,
  walrusCid,
  userAddress,
  suiClient,
);

// Done! No manual key distribution needed
```

### 4. Update Decryption Flow

#### Old Flow
```typescript
// Fetch SEAL-encrypted key from Walrus
const keyResponse = await fetch(`${WALRUS_URL}/${authorKeyBlobId}`);
const sealEncryptedKey = await keyResponse.json();

// Decrypt
const decryptedContent = await decryptComment(
  encrypted,
  sealEncryptedKey,
  suiClient,
);
```

#### New Flow
```typescript
// One-liner: SEAL handles key fetching
const plaintext = await decryptComment(
  commentId,
  walrusCid,
  userAddress,
  suiClient,
);

// SEAL key servers:
// 1. Check on-chain if user has access
// 2. If yes, provide decryption keys
// 3. Decrypt automatically
```

### 5. Update Smart Contract Calls

#### Old Contract Module
```
${PACKAGE_ID}::comments::post_encrypted_comment
${PACKAGE_ID}::comments::purchase_comment_access
${PACKAGE_ID}::comments::upvote_comment
${PACKAGE_ID}::comments::delete_comment
```

#### New Contract Module
```
${PACKAGE_ID}::encrypted_comments::post_encrypted_comment
${PACKAGE_ID}::encrypted_comments::purchase_access
${PACKAGE_ID}::encrypted_comments::upvote_comment
${PACKAGE_ID}::encrypted_comments::delete_comment
```

### 6. Remove Backend Dependencies

**Delete these calls:**
- `POST /api/comments/store-key` - No longer needed
- Any manual key encryption logic

**Keep these:**
- `GET /api/comments/:marketId` - Fetch comments
- `GET /api/comments/access/:id/:user` - Check access
- Other read-only endpoints

## Component Updates Required

### CommentSection.tsx

**Lines to Update:**

1. **Lines 26-29**: Update imports
2. **Lines 152-158**: Replace `encryptComment` with `postEncryptedComment`
3. **Line 409**: Update `decryptComment` call (simpler API)
4. **Remove**: Any `/api/comments/store-key` calls
5. **Remove**: Any `encryptKeyForPurchaser` usage

### Example Refactor

```typescript
// OLD: Complex multi-step posting
const handlePostEncrypted = async () => {
  try {
    const { encrypted, aesKey } = await encryptComment(text, author);
    const walrusCid = await uploadToWalrus(encrypted);
    const sealKey = await encryptKeyForPurchaser(aesKey, author);
    // ... multiple transactions ...
    // ... backend calls ...
  } catch (error) {
    console.error("Failed:", error);
  }
};

// NEW: Single function call
const handlePostEncrypted = async () => {
  try {
    const { commentId } = await postEncryptedComment(
      text,
      marketId,
      unlockPrice,
      suiClient,
      signAndExecuteTransaction,
    );
    console.log("Posted:", commentId);
  } catch (error) {
    console.error("Failed:", error);
  }
};
```

## Testing Checklist

- [ ] Post free encrypted comment (unlockPrice = 0)
- [ ] Post paid encrypted comment (unlockPrice > 0)
- [ ] Author can decrypt their own comment
- [ ] Non-purchaser cannot decrypt
- [ ] Purchase access to comment
- [ ] Purchaser can decrypt after payment
- [ ] Free comment access works
- [ ] Upvote comment
- [ ] Delete comment
- [ ] Withdraw earnings

## Benefits of New Architecture

✅ **Simpler API**: One function instead of 5+ steps
✅ **Automatic Key Management**: SEAL handles everything
✅ **No Backend Dependency**: No manual key encryption service
✅ **Actually Works**: Purchasers can decrypt (old system was broken)
✅ **Better Security**: Identity-based encryption
✅ **Scalable**: O(1) storage per comment

## Migration Timeline

1. **Phase 1**: Update CommentSection.tsx to use new library
2. **Phase 2**: Test on testnet
3. **Phase 3**: Deploy new contract to testnet
4. **Phase 4**: Update frontend to point to new contract
5. **Phase 5**: Migrate to mainnet

## Support

If you encounter issues:
1. Check SEAL key servers are available: `getAllowlistedKeyServers()`
2. Verify contract is deployed: Check `PACKAGE_ID`
3. Ensure Walrus is accessible
4. Check user has SUI for gas

See `ENCRYPTED_COMMENTS_ARCHITECTURE.md` for full documentation.
