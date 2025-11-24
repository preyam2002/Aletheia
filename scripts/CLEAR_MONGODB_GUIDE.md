# Guide: Delete All Documents from MongoDB Atlas

This guide provides multiple methods to delete all documents from all collections in your MongoDB Atlas database.

## ⚠️ WARNING

**This will permanently delete ALL data in your database. Make sure you have a backup if you need to recover this data later.**

---

## Method 1: Using the Provided Scripts (Recommended)

### Option A: TypeScript Script (Node.js)

```bash
# Make sure you have MONGODB_URI set in your environment
export MONGODB_URI="mongodb+srv://username:password@cluster.mongodb.net/database?retryWrites=true&w=majority"

# Run the script
cd /Users/preyam/repo/Aletheia
npx ts-node scripts/clear-mongodb.ts
```

### Option B: Shell Script (mongosh)

```bash
# Set MongoDB URI
export MONGODB_URI="mongodb+srv://username:password@cluster.mongodb.net/database?retryWrites=true&w=majority"

# Run the script
./scripts/clear-mongodb.sh
```

---

## Method 2: Using MongoDB Atlas UI

1. **Log in to MongoDB Atlas**

   - Go to https://cloud.mongodb.com
   - Sign in to your account

2. **Navigate to Collections**

   - Click on your cluster
   - Click "Browse Collections" or "Collections" tab
   - Select your database

3. **Delete Documents**
   - For each collection:
     - Click on the collection name
     - Click the "Delete" button (trash icon)
     - Select "Delete All Documents"
     - Confirm the deletion

**Note:** This method is manual and time-consuming if you have many collections.

---

## Method 3: Using MongoDB Compass

1. **Connect to Atlas**

   - Open MongoDB Compass
   - Paste your Atlas connection string
   - Connect to your database

2. **Delete Collections**
   - For each collection:
     - Right-click on the collection
     - Select "Drop Collection"
     - Confirm deletion

**Note:** This drops the entire collection (structure + data), not just documents.

---

## Method 4: Using mongosh (MongoDB Shell)

### Connect to Atlas

```bash
mongosh "mongodb+srv://username:password@cluster.mongodb.net/database"
```

### Delete All Documents

```javascript
// Get all collections
const collections = db.getCollectionNames();

// Delete all documents from each collection
collections.forEach(function (collectionName) {
  const collection = db.getCollection(collectionName);
  const count = collection.countDocuments();

  if (count > 0) {
    const result = collection.deleteMany({});
    print(`Deleted ${result.deletedCount} documents from ${collectionName}`);
  }
});
```

### Drop All Collections (More Destructive)

```javascript
// Get all collections
const collections = db.getCollectionNames();

// Drop each collection
collections.forEach(function (collectionName) {
  db.getCollection(collectionName).drop();
  print(`Dropped collection: ${collectionName}`);
});
```

---

## Method 5: Using Node.js Script Directly

Create a file `clear-db.js`:

```javascript
const mongoose = require("mongoose");

const MONGODB_URI = process.env.MONGODB_URI;

async function clearDatabase() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;

  const collections = await db.listCollections().toArray();

  for (const collection of collections) {
    const result = await db.collection(collection.name).deleteMany({});
    console.log(
      `Deleted ${result.deletedCount} documents from ${collection.name}`
    );
  }

  await mongoose.disconnect();
}

clearDatabase().catch(console.error);
```

Run it:

```bash
MONGODB_URI="mongodb+srv://..." node clear-db.js
```

---

## Quick Reference: Your Collections

Based on your codebase, you likely have these collections:

**Backend Collections:**

- `markets`
- `comments`
- `trades`
- `positions`
- `users`
- `marketstats`
- `earlyresolutions`
- `pricehistories`
- `probabilitysnapshots`
- `eventcursors`
- `oracleresolutions`
- `oracles`
- `earlyresolutionvotes`
- `adminmetrics`
- `downloads`
- `rewards`
- `resolutions`
- `referrals`
- `marketsuggestions`
- `follows`
- `activities`
- `userstats`

**Oracle Collections:**

- `markets` (oracle's copy)
- `trades` (oracle's copy)
- `oracle_event_cursors`

---

## Safety Tips

1. **Backup First**: Always backup your data before deleting

   ```bash
   mongodump --uri="mongodb+srv://..." --out=./backup
   ```

2. **Test in Development**: Test deletion scripts on a development database first

3. **Verify Connection**: Make sure you're connected to the correct database

4. **Check Collection Names**: List collections first to verify:
   ```javascript
   db.getCollectionNames();
   ```

---

## Restore from Backup

If you need to restore:

```bash
mongorestore --uri="mongodb+srv://..." ./backup
```
