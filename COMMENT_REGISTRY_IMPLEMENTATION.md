# Comment Registry Implementation

## Overview

This document describes the new comment registry system that solves the ID mismatch issue by creating a registry entry **before** encryption, using its ID for encryption, and then linking it to the comment when created.

## Architecture

### Global Shared Objects

1. **`CommentRegistry`** - Global shared object that stores:
   - `Table<commentId, Table<address, bool>>` - Maps comment IDs to user access records

2. **`CommentRegistryEntry`** - Per-comment registry entry (shared object) that stores:
   - `Table<address, bool>` - Direct access table for this entry
   - `comment_id: Option<ID>` - Linked comment ID (set when comment is created)
   - `author`, `market_id`, `unlock_price` - Metadata

### Flow

1. **Create Registry Entry** (before encryption)
   - User calls `create_registry_entry()` 
   - Gets a registry entry ID
   - This ID is used for encryption

2. **Encrypt Comment**
   - Use registry entry ID (not comment ID) for SEAL encryption
   - Upload encrypted data to Walrus

3. **Create Comment**
   - Call `post_encrypted_comment()` with registry entry
   - Links comment to registry entry
   - Comment stores `registry_entry_id`

4. **Purchase Access**
   - Updates both comment's `purchasers` VecSet and registry entry's access table

5. **Decrypt Comment**
   - Use registry entry ID for `seal_approve()`
   - Registry entry verifies access via its `Table<address, bool>`

## Contract Changes

### New Module: `comment_registry.move`

**Key Functions:**
- `create_registry()` - Create global registry (one-time)
- `create_registry_entry()` - Create entry before encryption
- `link_comment()` - Link comment to entry
- `grant_access()` - Grant access to user
- `has_access_via_entry()` - Check access via entry (for seal_approve)

### Updated: `encrypted_comments.move`

**Changes:**
- `post_encrypted_comment()` now requires `registry` and `registry_entry` parameters
- `purchase_access()` updates registry entry
- `seal_approve()` now uses registry entry instead of comment object
- `seal_approve()` ID format: `[package_id][registry_entry_id]` (64 bytes)

## Frontend Changes Needed

### 1. Create Registry Entry First

```typescript
// Create registry entry (get ID for encryption)
const tx1 = new Transaction();
tx1.moveCall({
  target: `${PACKAGE_ID}::comment_registry::create_registry_entry`,
  arguments: [
    tx1.object(REGISTRY_ID), // Global registry object ID
    tx1.pure.id(marketId),
    tx1.pure.u64(unlockPrice),
  ],
});
const result1 = await signAndExecute(tx1);
const registryEntryId = extractRegistryEntryId(result1);
```

### 2. Encrypt with Registry Entry ID

```typescript
// Use registry entry ID for encryption (not comment ID)
const result = await sealClient.encrypt({
  threshold,
  packageId: PACKAGE_ID,
  id: registryEntryId, // Use registry entry ID!
  data: plaintextBytes,
  aad,
});
```

### 3. Post Comment with Registry Entry

```typescript
const tx2 = new Transaction();
tx2.moveCall({
  target: `${PACKAGE_ID}::encrypted_comments::post_encrypted_comment`,
  arguments: [
    tx2.object(REGISTRY_ID),
    tx2.object(registryEntryId), // Registry entry object
    tx2.pure.id(marketId),
    tx2.pure.string(walrusCid),
    tx2.pure.u64(unlockPrice),
    tx2.pure.u64(Date.now()),
  ],
});
```

### 4. Decrypt with Registry Entry ID

```typescript
// Use registry entry ID for seal_approve
const fullSealId = new Uint8Array(64);
fullSealId.set(packageIdBytes, 0);
fullSealId.set(registryEntryIdBytes, 32); // Registry entry ID, not comment ID!

tx.moveCall({
  target: `${PACKAGE_ID}::encrypted_comments::seal_approve`,
  arguments: [
    tx.pure.vector("u8", Array.from(fullSealId)),
    tx.object(REGISTRY_ID),
    tx.object(registryEntryId), // Registry entry object
  ],
});
```

## Benefits

1. **No ID Mismatch** - Registry entry ID exists before encryption and is used consistently
2. **Access Control** - Registry entry's `Table<address, bool>` provides fast access checks
3. **Lumora Pattern** - Similar to Lumora's whitelist approach
4. **On-Chain Verification** - `seal_approve()` verifies access via registry entry

## Migration Notes

- Need to create global `CommentRegistry` object (one-time setup)
- Store `REGISTRY_ID` in environment/config
- Update frontend to create registry entry before encryption
- Update all contract calls to include registry and registry entry parameters


