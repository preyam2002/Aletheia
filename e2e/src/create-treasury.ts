/**
 * Create Treasury via Move Transaction
 * Calls create_treasury_with_coins to create YES/NO coin types and Treasury
 */

import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { fromHex } from '@mysten/sui/utils';
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { setGasPayment } from './utils/test-helpers';

dotenv.config({ path: join(process.cwd(), '.env') });

const NETWORK = (process.env.SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || '';

if (!PACKAGE_ID) {
  throw new Error('PACKAGE_ID not set');
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error('SUI_TEST_PRIVATE_KEY not set');
}

const suiClient = new SuiClient({ url: RPC_URL });

// Create keypair - use the same approach as test file with fallback
async function createKeypair(): Promise<Ed25519Keypair> {
  const privateKey = process.env.SUI_TEST_PRIVATE_KEY!;
  
  if (privateKey.startsWith('suiprivkey')) {
    try {
      // Try the test file approach first
      const { bech32 } = await import('@scure/base');
      const base32Part = privateKey.substring('suiprivkey1'.length);
      const fullBech32 = ('suiprivkey1' + base32Part) as `${string}1${string}`;
      const decoded = bech32.decode(fullBech32);
      
      // Skip version byte (first byte), get 32 bytes for secret key
      const secretKeyBytes = (decoded as { data?: Uint8Array }).data?.slice(1, 33) || new Uint8Array(decoded.words).slice(1, 33);
      return Ed25519Keypair.fromSecretKey(secretKeyBytes);
    } catch (err) {
      // Fallback: try using key directly (newer SDK might support it)
      try {
        return Ed25519Keypair.fromSecretKey(privateKey as unknown as Uint8Array);
      } catch {
        throw new Error(`Failed to decode Bech32 key: ${err instanceof Error ? err.message : 'Unknown'}`);
      }
    }
  } else {
    return Ed25519Keypair.fromSecretKey(fromHex(privateKey));
  }
}

async function createTreasury(): Promise<string> {
  console.log('🏦 Creating MarketTokenTreasury via Move transaction...\n');
  
  const keypair = await createKeypair();
  const address = keypair.toSuiAddress();
  
  console.log(`Package ID: ${PACKAGE_ID}`);
  console.log(`Caller: ${address}\n`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  // Call create_treasury_with_coins function
  tx.moveCall({
    target: `${PACKAGE_ID}::market_tokens::create_treasury_with_coins`,
    arguments: [],
  });

  console.log('📤 Executing transaction...');
  
  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  console.log(`✅ Transaction executed: ${result.digest}`);
  console.log(`   View: https://suiscan.xyz/${NETWORK}/txblock/${result.digest}\n`);

  // Wait for confirmation
  await suiClient.waitForTransaction({ digest: result.digest });
  console.log('✅ Transaction confirmed\n');

  // Extract Treasury ID from created objects
  const createdObjects = result.objectChanges?.filter(
    (change) => change.type === 'created' && change.objectType?.includes('MarketTokenTreasury')
  ) || [];

  if (createdObjects.length === 0) {
    // Try to find in effects
    const effectsCreated = result.effects?.created || [];
    const treasuryObj = effectsCreated.find((obj: { owner?: unknown; reference?: { objectId: string } }) => {
      const owner = obj.owner;
      return (typeof owner === 'object' && owner !== null && 'Shared' in owner) || owner === 'Shared';
    });
    
    if (treasuryObj?.reference?.objectId) {
      const treasuryId = treasuryObj.reference.objectId;
      console.log(`✅ Treasury created: ${treasuryId}\n`);
      return treasuryId;
    }
    
    throw new Error('Treasury ID not found in transaction result');
  }

  const treasuryId = (createdObjects[0] as { objectId: string }).objectId;
  console.log(`✅ Treasury created: ${treasuryId}\n`);
  
  return treasuryId;
}

async function main() {
  try {
    const treasuryId = await createTreasury();
    
    // Update .env file
    const envPath = join(process.cwd(), '.env');
    let envContent = '';
    
    try {
      envContent = readFileSync(envPath, 'utf8');
    } catch {
      // File doesn't exist
    }
    
    // Update or add TREASURY_ID
    if (envContent.includes('TREASURY_ID=')) {
      envContent = envContent.replace(/TREASURY_ID=.*/, `TREASURY_ID=${treasuryId}`);
    } else {
      envContent += `\nTREASURY_ID=${treasuryId}\n`;
    }
    
    writeFileSync(envPath, envContent);
    console.log(`✅ Updated .env with TREASURY_ID=${treasuryId}\n`);
    console.log('🎉 Treasury setup complete! You can now run: npm test\n');
    
  } catch (error) {
    console.error('❌ Error creating Treasury:', error);
    if (error instanceof Error) {
      console.error('Error message:', error.message);
      console.error('Stack:', error.stack);
    }
    process.exit(1);
  }
}

main();
