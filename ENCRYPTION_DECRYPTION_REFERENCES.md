# Encryption/Decryption and Contract References

## Overview

This document lists all code references for encryption/decryption functions and contract interactions in the Aletheia repository.

---

## 🔐 Frontend Encryption/Decryption Functions

### Main Encryption/Decryption Library

**File:** `frontend/src/lib/encryptedComments.ts`

#### Encryption Functions:

1. **`encryptComment()`** (Lines 119-195)

   - Encrypts comment with SEAL using temporary ID
   - Uses `SealClient.encrypt()` from `@mysten/seal`
   - Returns: `{ encryptedObject: Uint8Array, metadata: any }`
   - **Key Issue:** Uses temporary ID because comment doesn't exist yet

2. **`postEncryptedComment()`** (Lines 207-258)
   - Main function to post encrypted comments
   - Calls `encryptComment()` for paid comments
   - Uploads to Walrus
   - Calls contract: `${PACKAGE_ID}::encrypted_comments::post_encrypted_comment`
   - Returns: `{ digest: string }`

#### Decryption Functions:

3. **`decryptComment()`** (Lines 277-638)
   - Decrypts comment using SEAL for paid comments
   - Fetches plaintext from Walrus for free comments
   - Uses `SealClient.decrypt()` from `@mysten/seal`
   - Creates `seal_approve` transaction for key server verification
   - **Key Issue:** Extracts encryption ID from encrypted object (may not match comment ID)
   - **Contract Call:** `${PACKAGE_ID}::encrypted_comments::seal_approve`

#### Access Control Functions:

4. **`purchaseCommentAccess()`** (Lines 651-674)

   - Purchases access to encrypted comment
   - **Contract Call:** `${PACKAGE_ID}::encrypted_comments::purchase_access`

5. **`getFreeAccess()`** (Lines 683-696)

   - Gets free access to free comments
   - **Contract Call:** `${PACKAGE_ID}::encrypted_comments::free_access`

6. **`checkAccess()`** (Lines 708-735)

   - Checks if user has access to comment
   - **Contract Call:** `${PACKAGE_ID}::encrypted_comments::has_access`

7. **`withdrawEarnings()`** (Lines 744-757)
   - Withdraws earnings from comment (author only)
   - **Contract Call:** `${PACKAGE_ID}::encrypted_comments::withdraw_earnings`

---

## 📜 Move Contract Functions

### Contract: `contracts/sources/encrypted_comments.move`

#### Public Functions:

1. **`post_encrypted_comment()`** (Lines 71-110)

   - Creates new `EncryptedComment` object
   - Emits `CommentPosted` event
   - Parameters: `market_id: ID, walrus_cid: String, unlock_price: u64, created_at: u64`

2. **`purchase_access()`** (Lines 113-138)

   - Purchases access to encrypted comment
   - Validates payment amount
   - Adds purchaser to `purchasers` VecSet
   - Emits `AccessPurchased` event
   - Parameters: `comment: &mut EncryptedComment, payment: Coin<SUI>`

3. **`free_access()`** (Lines 141-154)

   - Grants free access to free comments
   - Parameters: `comment: &mut EncryptedComment`

4. **`withdraw_earnings()`** (Lines 157-176)

   - Withdraws earnings (author only)
   - Emits `EarningsWithdrawn` event
   - Parameters: `comment: &mut EncryptedComment`

5. **`upvote_comment()`** (Lines 179-197)

   - Upvotes a comment
   - Emits `CommentUpvoted` event
   - Parameters: `comment: &mut EncryptedComment`

6. **`delete_comment()`** (Lines 201-241)
   - Deletes comment (author only)
   - Returns earnings to author
   - Emits `CommentDeleted` event
   - Parameters: `comment: EncryptedComment`

#### SEAL Access Control:

7. **`seal_approve()`** (Lines 247-268)
   - **Entry function** called by SEAL key servers
   - Verifies user has access (purchaser or author)
   - **ID Format:** `[32 bytes package ID][32 bytes encryption ID]` (64 bytes total)
   - **Note:** Doesn't enforce ID matching (allows temp encryption IDs)
   - Parameters: `id: vector<u8>, comment: &EncryptedComment`

#### View Functions:

8. **`has_access()`** (Lines 272-274)

   - Checks if user has access
   - Returns: `bool`

9. **`walrus_cid()`** (Lines 276-278)

   - Returns Walrus CID
   - Returns: `String`

10. **`unlock_price()`** (Lines 280-282)

    - Returns unlock price
    - Returns: `u64`

11. **`author()`** (Lines 284-286)

    - Returns author address
    - Returns: `address`

12. **`earnings()`** (Lines 288-290)
    - Returns earnings amount
    - Returns: `u64`

---

## 🎨 Frontend Component Usage

### CommentSection Component

**File:** `frontend/src/components/CommentSection.tsx`

#### Imports (Lines 27-32):

```typescript
import {
  postEncryptedComment,
  purchaseCommentAccess,
  decryptComment,
  checkAccess,
} from "@/lib/encryptedComments";
```

#### Usage:

1. **Post Comment** (Lines 168-187)

   - Calls `postEncryptedComment()`
   - Handles both encrypted (paid) and plaintext (free) comments

2. **Purchase Access** (Lines 212-257)

   - Calls `purchaseCommentAccess()`
   - Updates purchasers list after purchase

3. **Decrypt Comment** (Lines 259-350)
   - Calls `decryptComment()`
   - Uses `signPersonalMessage` for SEAL authentication
   - Handles error messages including ID mismatch

---

## 🔑 SEAL SDK Usage

### SealClient Initialization

**Files:** `frontend/src/lib/encryptedComments.ts`

#### Key Server IDs (Lines 131-134):

```typescript
const serverObjectIds = [
  "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
  "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
];
```

#### SealClient Creation (Lines 136-143, 474-481):

```typescript
const sealClient = new SealClient({
  suiClient,
  serverConfigs: serverObjectIds.map((id) => ({
    objectId: id,
    weight: 1,
  })),
  verifyKeyServers: false,
});
```

#### Encryption (Lines 169-175):

```typescript
const result = await sealClient.encrypt({
  threshold,
  packageId: PACKAGE_ID,
  id: tempId, // Hex string - temporary ID
  data: plaintextBytes,
  aad,
});
```

#### Decryption (Lines 499-503):

```typescript
plaintextBytes = await sealClient.decrypt({
  data: encryptedBytes,
  sessionKey,
  txBytes, // Contains seal_approve transaction
});
```

---

## 🔄 Session Key Management

### Session Key Storage

**File:** `frontend/src/lib/sessionKeyStorage.ts`

- Imports `SessionKey` from `@mysten/seal`
- Caches session keys to avoid repeated signing
- Used by `decryptComment()` via `getOrCreateSessionKey()`

### Usage in Decryption (Lines 400-406):

```typescript
sessionKey = await getOrCreateSessionKey(
  userAddress,
  PACKAGE_ID,
  30, // 30 minute TTL
  suiClient,
  signPersonalMessage
);
```

---

## 📦 Contract Transaction Construction

### seal_approve Transaction (Lines 424-441):

```typescript
const tx = new Transaction();

// Construct full SEAL ID: [package ID][encryption ID]
const fullSealId = new Uint8Array(64);
fullSealId.set(packageIdBytes, 0);
fullSealId.set(encryptionIdBytes, 32);
const fullSealIdArray = Array.from(fullSealId);

tx.moveCall({
  target: `${PACKAGE_ID}::encrypted_comments::seal_approve`,
  arguments: [
    tx.pure.vector("u8", fullSealIdArray),
    tx.object(commentId), // Comment object for access verification
  ],
});
```

---

## 🐛 Known Issues

### ID Mismatch Problem (Lines 362-380, 545-554):

- **Issue:** Comments encrypted with temporary ID, but comment ID is different
- **Error:** "ID mismatch error: The comment was encrypted with ID 'X' but the comment ID is 'Y'"
- **Root Cause:** Cannot encrypt with comment ID because comment doesn't exist yet
- **Current Workaround:** Extracts encryption ID from encrypted object and uses it for `seal_approve()`

### Encryption ID Extraction (Lines 336-360):

```typescript
encryptedObj = EncryptedObject.parse(encryptedBytes);
encryptionId = encryptedObj.id; // May be in different format than expected
// Converts to bytes, handles 0x prefix, padding, etc.
```

---

## 📚 Other SEAL-Related Files

### Additional SEAL Implementations:

1. **`frontend/src/lib/seal.ts`** - Evidence encryption for early resolution
2. **`frontend/src/lib/sealEncryption.ts`** - Trade data encryption for sealed markets
3. **`e2e/src/utils/walrus-helper.ts`** - SEAL integration in E2E tests
4. **`oracle/src/earlyResolutionHandler.ts`** - Oracle decryption of evidence

---

## 🔍 Contract Event References

### Events Emitted:

1. **`CommentPosted`** - When comment is posted
2. **`AccessPurchased`** - When user purchases access
3. **`EarningsWithdrawn`** - When author withdraws earnings
4. **`CommentUpvoted`** - When comment is upvoted
5. **`CommentDeleted`** - When comment is deleted

### Event Indexing:

- **File:** `backend/src/services/EventIndexer.ts`
- **File:** `backend/src/services/eventHandlers.ts`
- Indexes `CommentPosted` events to sync comments to database

---

## 📝 Summary

### Encryption Flow:

1. User calls `postEncryptedComment()`
2. If paid: `encryptComment()` encrypts with SEAL using temp ID
3. Encrypted data uploaded to Walrus
4. Contract `post_encrypted_comment()` creates `EncryptedComment` object
5. Event `CommentPosted` emitted and indexed

### Decryption Flow:

1. User calls `decryptComment()`
2. Fetches encrypted data from Walrus
3. Extracts encryption ID from encrypted object
4. Creates `seal_approve` transaction with `[package ID][encryption ID]`
5. Gets/creates session key
6. Calls `SealClient.decrypt()` with transaction bytes
7. SEAL key servers call `seal_approve()` to verify access
8. Returns decrypted plaintext

### Key Differences from Lumora:

- **Lumora:** Encrypts with actual conversation ID (exists before encryption)
- **Aletheia:** Encrypts with temporary ID (comment doesn't exist yet)
- **Lumora:** `seal_approve` takes only conversation ID bytes (32 bytes)
- **Aletheia:** `seal_approve` takes `[package ID][encryption ID]` (64 bytes)

