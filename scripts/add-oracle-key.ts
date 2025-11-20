import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, "utf-8");
  const env: Record<string, string> = {};
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const [key, ...valueParts] = trimmed.split("=");
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join("=").trim();
      }
    }
  }
  return env;
}

const rootEnv = parseEnvFile(path.join(__dirname, "..", ".env"));
const oracleEnvPath = path.join(__dirname, "..", "oracle", ".env");
const oracleEnv = parseEnvFile(oracleEnvPath);

// Check for ORACLE_PRIVATE_KEY or SUI_TEST_PRIVATE_KEY
let oraclePrivateKey = 
  oracleEnv.ORACLE_PRIVATE_KEY || 
  rootEnv.ORACLE_PRIVATE_KEY || 
  rootEnv.SUI_TEST_PRIVATE_KEY ||
  process.env.ORACLE_PRIVATE_KEY ||
  process.env.SUI_TEST_PRIVATE_KEY;

if (oraclePrivateKey) {
  console.log("✅ Found private key");
  
  // Read current oracle/.env
  let content = fs.existsSync(oracleEnvPath) 
    ? fs.readFileSync(oracleEnvPath, "utf-8") 
    : "";
  
  // Update or add ORACLE_PRIVATE_KEY
  if (content.includes("ORACLE_PRIVATE_KEY=")) {
    content = content.replace(/ORACLE_PRIVATE_KEY=.*/g, `ORACLE_PRIVATE_KEY=${oraclePrivateKey}`);
  } else {
    if (content && !content.endsWith("\n")) {
      content += "\n";
    }
    content += `ORACLE_PRIVATE_KEY=${oraclePrivateKey}\n`;
  }
  
  fs.writeFileSync(oracleEnvPath, content);
  console.log("✅ Updated oracle/.env with ORACLE_PRIVATE_KEY");
} else {
  console.log("⚠️  ORACLE_PRIVATE_KEY not found in environment");
  console.log("   Please set it manually in oracle/.env");
  console.log("   You can use SUI_TEST_PRIVATE_KEY if it's the same wallet");
}




