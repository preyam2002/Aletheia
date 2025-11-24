#!/bin/bash
# Script to delete all documents from MongoDB using mongosh
# 
# Usage:
#   ./scripts/clear-mongodb.sh
# 
# Or with custom URI:
#   MONGODB_URI="mongodb+srv://..." ./scripts/clear-mongodb.sh

set -e

# Get MongoDB URI from environment or use default
MONGODB_URI="${MONGODB_URI:-mongodb://localhost:27017/aletheia}"

# Extract database name from URI
DB_NAME=$(echo "$MONGODB_URI" | sed -n 's/.*\/\([^?]*\).*/\1/p')
if [ -z "$DB_NAME" ]; then
  DB_NAME="aletheia"
fi

echo "🔌 Connecting to MongoDB..."
echo "   URI: $(echo "$MONGODB_URI" | sed 's/\/\/[^:]*:[^@]*@/\/\/***:***@/')"
echo "   Database: $DB_NAME"
echo ""

# Check if mongosh is available
if ! command -v mongosh &> /dev/null; then
  echo "❌ mongosh is not installed"
  echo "   Install it from: https://www.mongodb.com/try/download/shell"
  exit 1
fi

# Create a temporary JavaScript file for mongosh
TEMP_SCRIPT=$(mktemp)
cat > "$TEMP_SCRIPT" << 'EOF'
// Get all collections
const collections = db.getCollectionNames();

if (collections.length === 0) {
  print("ℹ️  No collections found. Database is already empty.");
  quit(0);
}

print(`📋 Found ${collections.length} collection(s):\n`);

// Delete all documents from each collection
collections.forEach(function(collectionName) {
  const collection = db.getCollection(collectionName);
  const count = collection.countDocuments();
  
  if (count === 0) {
    print(`⏭️  ${collectionName}: Already empty`);
  } else {
    const result = collection.deleteMany({});
    print(`🗑️  ${collectionName}: Deleted ${result.deletedCount} document(s)`);
  }
});

print("\n✅ All documents deleted successfully!");
EOF

# Run mongosh with the script
mongosh "$MONGODB_URI" --quiet < "$TEMP_SCRIPT"

# Clean up
rm "$TEMP_SCRIPT"

echo ""
echo "👋 Done!"

