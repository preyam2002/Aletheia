import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiClient } from '@mysten/sui/client';

export interface DecryptedEvidence {
  statement: string;
  evidence: string;
  submitter: string;
  timestamp: number;
  earlyResolutionJustification: string;
}

export class SealDecryptionService {
  private keypair: Ed25519Keypair;
  private suiClient: SuiClient;
  private rpcUrl: string;

  constructor(keypair: Ed25519Keypair, suiClient?: SuiClient) {
    console.log("🔧 [SEAL] Initializing SealDecryptionService...");
    this.keypair = keypair;
    // If no suiClient provided, create a default one
    // This is needed for SEAL decryption which requires on-chain key servers
    if (suiClient) {
      this.suiClient = suiClient;
      this.rpcUrl = process.env.SUI_RPC_URL || 'default';
    } else {
      this.rpcUrl = process.env.SUI_RPC_URL || 'https://fullnode.testnet.sui.io:443';
      this.suiClient = new SuiClient({
        url: this.rpcUrl
      });
    }
    console.log(`   Sui RPC URL: ${this.rpcUrl}`);
    console.log(`   Walrus Aggregator: ${process.env.WALRUS_AGGREGATOR || 'NOT SET'}`);
    console.log("✅ [SEAL] SealDecryptionService initialized");
  }

  /**
   * Decrypt SEAL encrypted evidence
   * SEAL (Sui Encrypted Archive Layer) allows users to encrypt data
   * that only the oracle can decrypt
   */
  async decryptEvidence(sealBlobId: string): Promise<DecryptedEvidence> {
    const startTime = Date.now();
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("🔓 [SEAL] Starting SEAL decryption...");
    console.log(`   SEAL Blob ID: ${sealBlobId}`);
    
    try {
      // Fetch the SEAL encrypted blob from Walrus
      console.log("📥 [SEAL] Fetching encrypted blob from Walrus...");
      const fetchStart = Date.now();
      const encryptedBlob = await this.fetchSealBlob(sealBlobId);
      const fetchTime = Date.now() - fetchStart;
      console.log(`   ✅ Blob fetched in ${fetchTime}ms`);
      console.log(`   Blob size: ${encryptedBlob.length} bytes`);

      // The blob should contain the encrypted data in SEAL format
      // Parse it as JSON to get the EncryptedData structure
      console.log("📄 [SEAL] Parsing encrypted blob...");
      const parseStart = Date.now();
      const blobText = new TextDecoder().decode(encryptedBlob);
      const encryptedData = JSON.parse(blobText) as {
        encryptedObject: string;
        key: string;
        metadata: {
          encryptedFor: string;
          timestamp: number;
          packageId: string;
          id: string;
        };
      };
      const parseTime = Date.now() - parseStart;
      console.log(`   ✅ Blob parsed in ${parseTime}ms`);
      console.log(`   Encrypted for: ${encryptedData.metadata.encryptedFor}`);
      console.log(`   Package ID: ${encryptedData.metadata.packageId}`);
      console.log(`   Timestamp: ${new Date(encryptedData.metadata.timestamp).toISOString()}`);

      // Import SEAL SDK dynamically
      console.log("📦 [SEAL] Loading SEAL SDK...");
      const sdkStart = Date.now();
      const seal = await import('@mysten/seal');
      const { AesGcm256, EncryptedObject } = seal;
      const sdkTime = Date.now() - sdkStart;
      console.log(`   ✅ SEAL SDK loaded in ${sdkTime}ms`);

      // Convert back from base64
      console.log("🔄 [SEAL] Converting base64 to bytes...");
      const convertStart = Date.now();
      const encryptedObjectBytes = Uint8Array.from(
        Buffer.from(encryptedData.encryptedObject, 'base64')
      );
      const keyBytes = Uint8Array.from(
        Buffer.from(encryptedData.key, 'base64')
      );
      const convertTime = Date.now() - convertStart;
      console.log(`   ✅ Conversion completed in ${convertTime}ms`);
      console.log(`   Encrypted object size: ${encryptedObjectBytes.length} bytes`);
      console.log(`   Key size: ${keyBytes.length} bytes`);

      // Parse encrypted object to get ciphertext
      console.log("🔍 [SEAL] Parsing encrypted object...");
      const parseObjStart = Date.now();
      const encryptedObj = EncryptedObject.parse(encryptedObjectBytes);
      const parseObjTime = Date.now() - parseObjStart;
      console.log(`   ✅ Encrypted object parsed in ${parseObjTime}ms`);
      console.log(`   Ciphertext type: ${encryptedObj.ciphertext.$kind}`);

      // Decrypt using the key
      if (encryptedObj.ciphertext.$kind === 'Aes256Gcm') {
        console.log("🔓 [SEAL] Decrypting with AES-256-GCM...");
        const decryptStart = Date.now();
        const plaintextBytes = await AesGcm256.decrypt(
          keyBytes,
          encryptedObj.ciphertext
        );
        const decryptTime = Date.now() - decryptStart;
        console.log(`   ✅ Decryption completed in ${decryptTime}ms`);
        console.log(`   Plaintext size: ${plaintextBytes.length} bytes`);
        
        const plaintext = new TextDecoder().decode(plaintextBytes);

        // Parse decrypted JSON
        console.log("📄 [SEAL] Parsing decrypted evidence...");
        const evidenceParseStart = Date.now();
        const evidence = JSON.parse(plaintext) as DecryptedEvidence;
        const evidenceParseTime = Date.now() - evidenceParseStart;
        console.log(`   ✅ Evidence parsed in ${evidenceParseTime}ms`);

        const totalTime = Date.now() - startTime;
        console.log("✅ [SEAL] Evidence decrypted successfully");
        console.log(`   Submitter: ${evidence.submitter}`);
        console.log(`   Timestamp: ${new Date(evidence.timestamp).toISOString()}`);
        console.log(`   Statement: ${evidence.statement.substring(0, 100)}${evidence.statement.length > 100 ? "..." : ""}`);
        console.log(`   Evidence length: ${evidence.evidence.length} characters`);
        console.log(`   Justification length: ${evidence.earlyResolutionJustification?.length || 0} characters`);
        console.log(`   Total processing time: ${totalTime}ms`);
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

        return evidence;
      } else {
        throw new Error(`Unsupported ciphertext type: ${encryptedObj.ciphertext.$kind}`);
      }
    } catch (error) {
      const totalTime = Date.now() - startTime;
      console.error("❌ [SEAL] Failed to decrypt SEAL evidence:");
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      throw new Error(`Failed to decrypt evidence: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Fetch SEAL encrypted blob from Walrus
   */
  private async fetchSealBlob(blobId: string): Promise<Uint8Array> {
    const walrusUrl = process.env.WALRUS_AGGREGATOR;
    if (!walrusUrl) {
      throw new Error("WALRUS_AGGREGATOR not set in environment variables");
    }
    
    const url = `${walrusUrl}/v1/${blobId}`;
    console.log(`   📡 Fetching from: ${url}`);
    
    try {
      const fetchStart = Date.now();
      const response = await fetch(url);
      const fetchTime = Date.now() - fetchStart;
      
      console.log(`   ✅ HTTP response received in ${fetchTime}ms`);
      console.log(`   Status: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch blob: ${response.status} ${response.statusText}`);
      }

      const arrayBufferStart = Date.now();
      const arrayBuffer = await response.arrayBuffer();
      const arrayBufferTime = Date.now() - arrayBufferStart;
      console.log(`   ✅ ArrayBuffer converted in ${arrayBufferTime}ms`);
      console.log(`   Blob size: ${arrayBuffer.byteLength} bytes`);
      
      return new Uint8Array(arrayBuffer);
    } catch (error) {
      console.error('❌ [SEAL] Error fetching SEAL blob:');
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      throw error;
    }
  }

  /**
   * Verify if evidence is sufficient for early resolution
   */
  canResolveEarly(evidence: DecryptedEvidence, marketStatement: string): boolean {
    console.log("🔍 [SEAL] Checking if early resolution is possible...");
    console.log(`   Market statement: ${marketStatement.substring(0, 100)}${marketStatement.length > 100 ? "..." : ""}`);
    
    // Check if evidence provides conclusive proof
    // This is a simple check - AI oracle will do deeper analysis
    const hasJustification = Boolean(
      evidence.earlyResolutionJustification &&
      evidence.earlyResolutionJustification.length > 10
    );
    console.log(`   Has justification: ${hasJustification} (length: ${evidence.earlyResolutionJustification?.length || 0})`);

    const hasEvidence = Boolean(
      evidence.evidence && evidence.evidence.length > 50
    );
    console.log(`   Has evidence: ${hasEvidence} (length: ${evidence.evidence?.length || 0})`);

    const evidenceAge = Date.now() - evidence.timestamp;
    const isRecent = evidenceAge < 1000 * 60 * 60 * 24; // Within 24 hours
    const ageHours = evidenceAge / (1000 * 60 * 60);
    console.log(`   Is recent: ${isRecent} (age: ${ageHours.toFixed(2)} hours)`);

    const canResolve = hasJustification && hasEvidence && isRecent;
    console.log(`   ✅ Can resolve early: ${canResolve}`);
    
    if (!canResolve) {
      console.log("   ⚠️  Early resolution criteria not met:");
      if (!hasJustification) console.log("      - Missing or insufficient justification");
      if (!hasEvidence) console.log("      - Missing or insufficient evidence");
      if (!isRecent) console.log("      - Evidence is too old (>24 hours)");
    }

    return canResolve;
  }
}
