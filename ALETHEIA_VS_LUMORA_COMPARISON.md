# Aletheia vs Lumora: SEAL Encryption/Decryption Code Comparison

This document shows the key code differences between Aletheia and Lumora implementations for SEAL encryption/decryption.

---

## 🔑 Key Differences Summary

| Aspect                      | **Lumora**                                         | **Aletheia**                                                   |
| --------------------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| **ID Format**               | 32 bytes (conversation ID only)                    | 64 bytes (`[package_id][comment_id]`)                          |
| **Encryption Timing**       | Encrypts with ID that exists **before** encryption | Encrypts with ID **after** comment is created                  |
| **seal_approve Parameters** | Only conversation ID bytes (32 bytes)              | `[package_id][comment_id]` (64 bytes) + registry + comment_id  |
| **Access Control**          | Conversation whitelist                             | Comment registry with `Table<commentId, Table<address, bool>>` |

---

## 📝 Code Comparison

### 1. Encryption Function

#### **Lumora Pattern** (Expected)

```typescript
// Lumora: Conversation ID exists before encryption
async function encryptMessage(
  plaintext: string,
  conversationId: string,  // Already exists
  suiClient: SuiClient
) {
  const sealClient = new SealClient({...});

  const result = await sealClient.encrypt({
    threshold: 1,
    packageId: PACKAGE_ID,
    id: conversationId,  // 32 bytes - conversation ID only
    data: plaintextBytes,
    aad,
  });

  return result.encryptedObject;
}
```

#### **Aletheia Implementation** (`frontend/src/lib/encryptedComments.ts:175-243`)

```typescript
// Aletheia: Comment ID is known after comment creation
export async function encryptComment(
  plaintext: string,
  commentId: string, // Comment already created
  marketId: string,
  suiClient: SuiClient
): Promise<{ encryptedObject: Uint8Array; metadata: any }> {
  const sealClient = new SealClient({
    suiClient,
    serverConfigs: serverObjectIds.map((id) => ({
      objectId: id,
      weight: 1,
    })),
    verifyKeyServers: false,
  });

  // Use the actual comment ID for encryption (comment exists now)
  const commentIdBytes = hexToBytes(commentId);
  if (commentIdBytes.length !== 32) {
    throw new Error(
      `Invalid comment ID length: ${commentIdBytes.length}, expected 32`
    );
  }

  const plaintextBytes = new TextEncoder().encode(plaintext);
  const aad = new TextEncoder().encode(`aletheia:comment:${marketId}`);

  const threshold = NETWORK === "mainnet" ? 2 : 1;

  const result = await sealClient.encrypt({
    threshold,
    packageId: PACKAGE_ID,
    id: commentId, // ✅ Uses comment ID (hex string)
    data: plaintextBytes,
    aad,
  });

  return {
    encryptedObject: result.encryptedObject,
    metadata: {
      marketId,
      commentId,
      timestamp: Date.now(),
      packageId: PACKAGE_ID,
    },
  };
}
```

**Difference:**

- Lumora: ID exists before encryption
- Aletheia: Comment must be created first, then encrypted with its ID

---

### 2. Decryption: seal_approve Transaction

#### **Lumora Pattern** (Expected)

```typescript
// Lumora: Only conversation ID bytes (32 bytes)
async function decryptMessage(
  conversationId: string,
  encryptedBytes: Uint8Array,
  suiClient: SuiClient
) {
  const conversationIdBytes = hexToBytes(conversationId);

  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::messaging::seal_approve`,
    arguments: [
      tx.pure.vector("u8", Array.from(conversationIdBytes)), // 32 bytes only
    ],
  });

  const txBytes = await tx.build({
    client: suiClient,
    onlyTransactionKind: true,
  });

  const plaintextBytes = await sealClient.decrypt({
    data: encryptedBytes,
    sessionKey,
    txBytes,
  });

  return new TextDecoder().decode(plaintextBytes);
}
```

#### **Aletheia Implementation** (`frontend/src/lib/encryptedComments.ts:417-487`)

```typescript
// Aletheia: [package_id][comment_id] format (64 bytes)
export async function decryptComment(
  commentId: string,
  walrusCid: string,
  userAddress: string,
  suiClient: SuiClient,
  unlockPrice: number = 0,
  signPersonalMessage?: (message: Uint8Array) => Promise<string>
): Promise<string> {
  // ... fetch encrypted data from Walrus ...

  // Prepare IDs for seal_approve transaction
  const packageIdBytes = hexToBytes(PACKAGE_ID);
  const commentIdBytes = hexToBytes(commentId);

  // ✅ Construct 64-byte ID: [32 bytes package ID][32 bytes comment ID]
  const fullSealId = new Uint8Array(64);
  fullSealId.set(packageIdBytes, 0); // First 32 bytes: package ID
  fullSealId.set(commentIdBytes, 32); // Last 32 bytes: comment ID
  const fullSealIdArray = Array.from(fullSealId);

  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::seal_approve`,
    arguments: [
      tx.pure.vector("u8", fullSealIdArray), // ✅ 64 bytes: [package_id][comment_id]
      tx.object(COMMENT_REGISTRY_ID), // ✅ Registry object
      tx.pure.id(commentId), // ✅ Comment ID for registry lookup
    ],
  });

  const txBytes = await tx.build({
    client: suiClient,
    onlyTransactionKind: true,
  });

  const plaintextBytes = await sealClient.decrypt({
    data: encryptedBytes,
    sessionKey,
    txBytes,
  });

  return new TextDecoder().decode(plaintextBytes);
}
```

**Differences:**

1. **ID Format**: Lumora uses 32 bytes, Aletheia uses 64 bytes
2. **Parameters**: Aletheia passes registry object and comment_id separately
3. **Access Control**: Aletheia uses registry lookup, Lumora likely uses conversation whitelist

---

### 3. Contract: seal_approve Function

#### **Lumora Pattern** (Expected)

```move
// Lumora: Only conversation ID bytes
entry fun seal_approve(
    conversation_id: vector<u8>,  // 32 bytes only
    ctx: &TxContext,
) {
    let user = ctx.sender();

    // Verify user has access to conversation
    assert!(
        conversation_whitelist::has_access(conversation_id, user),
        ENoAccess
    );
}
```

#### **Aletheia Implementation** (`contracts/sources/encrypted_comments.move:286-302`)

```move
// Aletheia: [package_id][comment_id] format + registry
entry fun seal_approve(
    id: vector<u8>,              // ✅ 64 bytes: [package_id][comment_id]
    registry: &CommentRegistry,   // ✅ Registry object
    comment_id: ID,               // ✅ Comment ID for registry lookup
    ctx: &TxContext,
) {
    let user = ctx.sender();

    // ✅ Verify ID format: [32 bytes package ID][32 bytes comment ID]
    assert!(id.length() == 64, EInvalidId);

    // ✅ Verify user has access via registry: Table<commentId, Table<address, bool>>
    assert!(
        comment_registry::has_access(registry, comment_id, user),
        ENoAccess
    );
}
```

**Differences:**

1. **ID Length**: Lumora expects 32 bytes, Aletheia expects 64 bytes
2. **Parameters**: Aletheia has 3 parameters vs Lumora's 1
3. **Access Check**: Aletheia uses nested table lookup, Lumora likely uses simpler whitelist

---

### 4. Encryption Flow

#### **Lumora Flow**

```
1. Create conversation (conversation ID exists)
2. Encrypt message with conversation ID
3. Store encrypted message
4. Decrypt: Use conversation ID for seal_approve
```

#### **Aletheia Flow** (`frontend/src/lib/encryptedComments.ts:257-354`)

```typescript
// 1. Create comment on-chain (gets commentId)
const tx = new Transaction();
tx.moveCall({
  target: `${PACKAGE_ID}::encrypted_comments::post_encrypted_comment`,
  arguments: [
    /* ... */
  ],
});
const result = await signAndExecute(tx);
const commentId = extractCommentId(result); // ✅ Extract commentId from transaction

// 2. Encrypt premium content with commentId (AFTER comment creation)
if (premiumContent && unlockPrice > 0 && commentId) {
  const { encryptedObject } = await encryptComment(
    premiumContent,
    commentId, // ✅ Use actual comment ID
    marketId,
    suiClient
  );

  // 3. Upload encrypted data to Walrus
  const encryptedCid = await uploadToWalrus(encryptedObject);

  // 4. Update comment's walrus_cid with encrypted version
  const updateTx = new Transaction();
  updateTx.moveCall({
    target: `${PACKAGE_ID}::encrypted_comments::update_walrus_cid`,
    arguments: [updateTx.object(commentId), updateTx.pure.string(encryptedCid)],
  });
  await signAndExecute(updateTx);
}
```

**Difference:**

- Lumora: ID exists before encryption
- Aletheia: Comment created first, then encrypted with its ID (two-step process)

---

## 🐛 The ID Mismatch Problem

### Why Aletheia Has This Issue

The error message:

```
ID mismatch error: The comment was encrypted with ID "0x762a9c..."
but there may be a mismatch.
```

**Root Cause:**

1. Comment is created on-chain → gets `commentId`
2. Premium content is encrypted with `commentId`
3. During decryption, if a different `commentId` is used, SEAL detects mismatch

**Possible Scenarios:**

- Comment was encrypted with temporary/placeholder ID before actual comment creation
- Wrong `commentId` passed to `decryptComment()`
- Encrypted object contains embedded ID that doesn't match `commentId`

### Why Lumora Doesn't Have This Issue

- Conversation ID exists **before** encryption
- Same ID used consistently for encryption and decryption
- No two-step creation process

---

## 🔧 Potential Solutions

### Option 1: Use Registry Entry ID (Recommended)

Create registry entry **before** encryption (similar to Lumora's conversation pattern):

```typescript
// 1. Create registry entry (ID exists before encryption)
const registryEntryId = await createRegistryEntry(...);

// 2. Encrypt with registry entry ID
const { encryptedObject } = await encryptComment(
  premiumContent,
  registryEntryId,  // ✅ Use registry entry ID
  marketId,
  suiClient
);

// 3. Create comment and link to registry entry
await postEncryptedComment(..., registryEntryId);
```

### Option 2: Extract ID from Encrypted Object

Parse the encrypted object to get the actual encryption ID:

```typescript
import { EncryptedObject } from "@mysten/seal";

const encryptedObj = EncryptedObject.parse(encryptedBytes);
const encryptionId = encryptedObj.id; // Get actual ID used during encryption
```

### Option 3: Store Encryption ID in Comment Metadata

Store the encryption ID on-chain when creating the comment.

---

## 📊 Summary Table

| Feature                         | Lumora                              | Aletheia                              |
| ------------------------------- | ----------------------------------- | ------------------------------------- |
| **ID Format**                   | 32 bytes (conversation ID)          | 64 bytes (`[package_id][comment_id]`) |
| **ID Exists Before Encryption** | ✅ Yes                              | ❌ No (created after)                 |
| **seal_approve ID Length**      | 32 bytes                            | 64 bytes                              |
| **seal_approve Parameters**     | 1 (conversation_id)                 | 3 (id, registry, comment_id)          |
| **Access Control**              | Conversation whitelist              | Registry table lookup                 |
| **ID Mismatch Risk**            | Low                                 | High (two-step process)               |
| **Session Key Pattern**         | ✅ Same (from sessionKeyStorage.ts) | ✅ Same                               |

---

## 📚 References

- Aletheia encryption: `frontend/src/lib/encryptedComments.ts`
- Aletheia contract: `contracts/sources/encrypted_comments.move`
- Session key storage: `frontend/src/lib/sessionKeyStorage.ts` (same pattern as Lumora)
- Documentation: `ENCRYPTION_DECRYPTION_REFERENCES.md`

