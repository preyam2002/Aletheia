#!/usr/bin/env tsx
/**
 * Helper script to manually set the Treasury ID in frontend/.env.local
 * 
 * Usage:
 *   npx tsx scripts/set-treasury-id.ts <treasury-id>
 * 
 * Example:
 *   npx tsx scripts/set-treasury-id.ts 0x1234567890abcdef...
 */

import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const treasuryId = process.argv[2];

if (!treasuryId) {
  console.error("❌ Error: Treasury ID is required");
  console.log("\nUsage:");
  console.log("  npx tsx scripts/set-treasury-id.ts <treasury-id>");
  console.log("\nExample:");
  console.log("  npx tsx scripts/set-treasury-id.ts 0x1234567890abcdef...");
  console.log("\nTo find your Treasury ID:");
  console.log("  1. Check your deployment transaction output");
  console.log("  2. Look for shared objects of type ProtocolTreasury");
  console.log("  3. Or run: npx tsx scripts/find-treasury.ts");
  process.exit(1);
}

// Validate treasury ID format (should start with 0x and be hex)
if (!treasuryId.startsWith("0x") || treasuryId.length < 10) {
  console.error("❌ Error: Invalid treasury ID format. Should start with 0x and be a valid hex string");
  process.exit(1);
}

const frontendEnvPath = path.join(__dirname, "..", "frontend", ".env.local");

// Create file if it doesn't exist
if (!fs.existsSync(frontendEnvPath)) {
  fs.writeFileSync(frontendEnvPath, "# Frontend Configuration\n", "utf-8");
  console.log("✅ Created frontend/.env.local");
}

// Read existing content
let content = fs.readFileSync(frontendEnvPath, "utf-8");

// Update or add NEXT_PUBLIC_TREASURY_ID
if (content.includes("NEXT_PUBLIC_TREASURY_ID=")) {
  content = content.replace(/NEXT_PUBLIC_TREASURY_ID=.*/g, `NEXT_PUBLIC_TREASURY_ID=${treasuryId}`);
  console.log("✅ Updated NEXT_PUBLIC_TREASURY_ID in frontend/.env.local");
} else {
  content += `\nNEXT_PUBLIC_TREASURY_ID=${treasuryId}\n`;
  console.log("✅ Added NEXT_PUBLIC_TREASURY_ID to frontend/.env.local");
}

fs.writeFileSync(frontendEnvPath, content, "utf-8");

console.log(`\n✅ Treasury ID set to: ${treasuryId}`);
console.log("\n⚠️  Note: You may need to restart your Next.js dev server for changes to take effect.");

