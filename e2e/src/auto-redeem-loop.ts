/**
 * Loop script that keeps running auto-redeem until funds are recovered
 * 
 * This script runs the auto-redeem script repeatedly until:
 * - Funds are successfully recovered, OR
 * - User stops it manually (Ctrl+C)
 * 
 * Usage:
 *   npm run auto-redeem-loop
 */

import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

let runCount = 0;
let totalRecovered = 0;
let lastRunHadRecovery = false;

async function runAutoRedeem(): Promise<{ recovered: number; hadRecovery: boolean }> {
  runCount++;
  const timestamp = new Date().toISOString();
  console.log(`\n${"=".repeat(60)}`);
  console.log(`🔄 Run #${runCount} - ${timestamp}`);
  console.log(`${"=".repeat(60)}\n`);

  lastRunHadRecovery = false;
  
  try {
    const { stdout, stderr } = await execAsync("tsx src/auto-redeem-all.ts", {
      cwd: process.cwd(),
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
    });

    const output = stdout + stderr;
    
    // Check for successful redemption
    const redemptionMatches = output.match(/Successfully redeemed: ([\d.]+) SUI/g);
    if (redemptionMatches) {
      redemptionMatches.forEach((match) => {
        const amountMatch = match.match(/([\d.]+)/);
        if (amountMatch) {
          const amount = parseFloat(amountMatch[1]);
          totalRecovered += amount;
          lastRunHadRecovery = true;
        }
      });
    }

    // Also check summary
    const totalMatch = output.match(/Total Recovered: ([\d.]+) SUI/);
    if (totalMatch && parseFloat(totalMatch[1]) > 0) {
      lastRunHadRecovery = true;
    }

    return { recovered: totalRecovered, hadRecovery: lastRunHadRecovery };
  } catch (error: any) {
    // Script might exit with non-zero but still have output
    const output = (error.stdout || "") + (error.stderr || "");
    
    // Check for successful redemption even in error case
    const redemptionMatches = output.match(/Successfully redeemed: ([\d.]+) SUI/g);
    if (redemptionMatches) {
      redemptionMatches.forEach((match: string) => {
        const amountMatch = match.match(/([\d.]+)/);
        if (amountMatch) {
          const amount = parseFloat(amountMatch[1]);
          totalRecovered += amount;
          lastRunHadRecovery = true;
        }
      });
    }

    return { recovered: totalRecovered, hadRecovery: lastRunHadRecovery };
  }
}

async function main() {
  console.log("🚀 Auto-Redeem Loop - Will keep running until funds are recovered");
  console.log("Press Ctrl+C to stop\n");

  const delayBetweenRuns = 30000; // 30 seconds
  let consecutiveNoRecovery = 0;
  const maxConsecutiveNoRecovery = 10; // Stop after 10 runs with no recovery

  try {
    while (true) {
      lastRunHadRecovery = false;
      const result = await runAutoRedeem();

      if (result.hadRecovery) {
        consecutiveNoRecovery = 0;
        console.log(`\n✅ Funds recovered in this run! Total recovered so far: ${result.recovered} SUI`);
        console.log(`⏳ Waiting ${delayBetweenRuns / 1000} seconds before next check...\n`);
      } else {
        consecutiveNoRecovery++;
        console.log(`\n📊 Summary after ${runCount} run(s):`);
        console.log(`   Total Recovered: ${result.recovered} SUI`);
        console.log(`   Consecutive runs with no recovery: ${consecutiveNoRecovery}/${maxConsecutiveNoRecovery}`);
        
        if (consecutiveNoRecovery >= maxConsecutiveNoRecovery) {
          console.log(`\n⏸️  Stopping after ${maxConsecutiveNoRecovery} consecutive runs with no recovery.`);
          console.log(`   If markets become resolvable or you add more addresses, run again.`);
          break;
        }
        
        console.log(`⏳ Waiting ${delayBetweenRuns / 1000} seconds before next run...\n`);
      }

      await new Promise((resolve) => setTimeout(resolve, delayBetweenRuns));
    }
  } catch (error) {
    console.error("\n❌ Fatal error:", error);
    process.exit(1);
  }
}

// Handle Ctrl+C gracefully
process.on("SIGINT", () => {
  console.log("\n\n🛑 Stopping auto-redeem loop...");
  console.log(`📊 Total runs: ${runCount}`);
  console.log(`💰 Total recovered: ${totalRecovered} SUI`);
  process.exit(0);
});

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

