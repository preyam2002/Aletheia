/**
 * Nautilus Oracle Service
 * Integrates with AWS Nitro Enclave-based oracle for attestation-verified resolutions
 */

import axios, { AxiosInstance } from 'axios';
import { SuiClient } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';

interface AttestationDocument {
  attestation_document: string; // Base64 encoded
  public_key: string; // Base64 encoded
  timestamp: number;
}

interface ResolutionResult {
  market_id: string;
  outcome: boolean;
  winning_outcome_index?: number; // For multi-outcome markets
  confidence: number;
  reasoning: string;
  attestation_document: string; // Base64 encoded
  signature: string; // Base64 encoded
  timestamp: number;
}

interface NautilusHealth {
  proxy: string;
  enclave: {
    status: string;
    checks: [string, boolean][];
  };
  lastCheck: string;
}

export class NautilusOracleService {
  private client: AxiosInstance;
  private suiClient: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private oracleCapId: string;
  private registryId: string;

  constructor(
    proxyUrl: string,
    suiClient: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    oracleCapId: string,
    registryId: string
  ) {
    this.client = axios.create({
      baseURL: proxyUrl,
      timeout: 120000, // 2 minutes for AI processing
    });
    this.suiClient = suiClient;
    this.keypair = keypair;
    this.packageId = packageId;
    this.oracleCapId = oracleCapId;
    this.registryId = registryId;
  }

  /**
   * Check health of Nautilus oracle (proxy + enclave)
   */
  async checkHealth(): Promise<NautilusHealth> {
    const response = await this.client.get<NautilusHealth>('/health');
    return response.data;
  }

  /**
   * Get attestation document from enclave
   */
  async getAttestation(): Promise<AttestationDocument> {
    const response = await this.client.get<AttestationDocument>('/attestation');
    return response.data;
  }

  /**
   * Process a resolution request with attestation verification
   */
  async resolveMarket(
    marketId: string,
    claim: string,
    evidenceBlobId: string,
    outcomes?: string[]
  ): Promise<ResolutionResult> {
    console.log(`🔐 [Nautilus] Processing attestation-verified resolution for ${marketId}`);

    const response = await this.client.post<ResolutionResult>('/process_data', {
      market_id: marketId,
      claim,
      evidence_blob_id: evidenceBlobId,
      outcomes, // Pass outcomes for multi-outcome markets
    });

    console.log(`🔍 [Nautilus] Raw Response Status: ${response.status}`);
    console.log(`🔍 [Nautilus] Raw Response Headers:`, response.headers);
    console.log(`🔍 [Nautilus] Raw Response Data:`, JSON.stringify(response.data, null, 2));

    console.log(`✅ [Nautilus] Resolution complete: ${response.data.outcome}`);
    if (response.data.winning_outcome_index !== undefined) {
      console.log(`   Winning Outcome Index: ${response.data.winning_outcome_index}`);
    }
    console.log(`   Confidence: ${(response.data.confidence * 100).toFixed(1)}%`);
    console.log(`   Attestation size: ${response.data.attestation_document.length} bytes (base64)`);

    return response.data;
  }

  /**
   * Submit attestation-verified resolution to Sui blockchain
   */
  async submitAttestationResolution(
    result: ResolutionResult,
    clockId: string = '0x6'
  ): Promise<string> {
    console.log(`📤 [Nautilus] Submitting attestation-verified resolution to blockchain`);

    const tx = new Transaction();

    // Convert base64 attestation and signature to byte arrays
    const attestationBytes = Array.from(Buffer.from(result.attestation_document, 'base64'));
    const signatureBytes = Array.from(Buffer.from(result.signature, 'base64'));

    if (result.winning_outcome_index !== undefined && result.winning_outcome_index !== null) {
      // Multi-outcome resolution
      console.log(`   Type: Multi-Outcome (Index: ${result.winning_outcome_index})`);
      tx.moveCall({
        target: `${this.packageId}::lmsr_market::resolve_market_with_attestation`,
        arguments: [
          tx.object(result.market_id),
          tx.object(clockId),
          tx.pure.u64(result.winning_outcome_index),
          tx.pure.vector('u8', attestationBytes),
          tx.pure.vector('u8', signatureBytes),
          tx.object(this.oracleCapId),
          tx.object(this.registryId),
        ],
      });
    } else {
      // Binary resolution
      console.log(`   Type: Binary (Outcome: ${result.outcome})`);
      tx.moveCall({
        target: `${this.packageId}::lmsr_market::resolve_binary_market_with_attestation`,
        arguments: [
          tx.object(result.market_id),
          tx.object(clockId),
          tx.pure.bool(result.outcome),
          tx.pure.vector('u8', attestationBytes),
          tx.pure.vector('u8', signatureBytes),
          tx.object(this.oracleCapId),
          tx.object(this.registryId),
        ],
      });
    }

    const txResult = await this.suiClient.signAndExecuteTransaction({
      transaction: tx,
      signer: this.keypair,
      options: {
        showEffects: true,
        showObjectChanges: true,
      },
    });

    if (txResult.effects?.status?.status !== 'success') {
      throw new Error(`Transaction failed: ${txResult.effects?.status?.error}`);
    }

    console.log(`✅ [Nautilus] Attestation-verified resolution submitted: ${txResult.digest}`);

    return txResult.digest;
  }

  /**
   * End-to-end: Resolve market with attestation and submit to blockchain
   */
  async resolveAndSubmit(
    marketId: string,
    claim: string,
    evidenceBlobId: string,
    outcomes?: string[]
  ): Promise<{ resolution: ResolutionResult; txDigest: string; responseTime: number }> {
    const startTime = Date.now();

    // Step 1: Get attestation-verified resolution from enclave
    const resolution = await this.resolveMarket(marketId, claim, evidenceBlobId, outcomes);

    // Step 2: Submit to blockchain with attestation
    const txDigest = await this.submitAttestationResolution(resolution);

    const responseTime = Date.now() - startTime;

    return { resolution, txDigest, responseTime };
  }

  /**
   * Compare traditional oracle vs Nautilus oracle
   * Useful for gradual migration and validation
   */
  async compareOracles(
    marketId: string,
    claim: string,
    evidenceBlobId: string,
    traditionalResult: { outcome: boolean; confidence: number }
  ): Promise<{
    match: boolean;
    nautilus: ResolutionResult;
    traditional: { outcome: boolean; confidence: number };
  }> {
    const nautilus = await this.resolveMarket(marketId, claim, evidenceBlobId);

    const match = nautilus.outcome === traditionalResult.outcome;

    if (!match) {
      console.warn(`⚠️  [Nautilus] Oracle disagreement detected!`);
      console.warn(`   Traditional: ${traditionalResult.outcome} (${traditionalResult.confidence})`);
      console.warn(`   Nautilus: ${nautilus.outcome} (${nautilus.confidence})`);
    }

    return {
      match,
      nautilus,
      traditional: traditionalResult,
    };
  }

  /**
   * Resolve market early with attestation verification
   * Bypasses resolve_time check on-chain
   */
  async resolveEarly(
    marketId: string,
    claim: string,
    evidenceBlobId: string,
    outcomes?: string[]
  ): Promise<{ resolution: ResolutionResult; txDigest: string; responseTime: number }> {
    console.log(`🔐 [Nautilus] Processing EARLY resolution for ${marketId}`);

    const startTime = Date.now();

    // Step 1: Get attestation-verified resolution from enclave
    const resolution = await this.resolveMarket(marketId, claim, evidenceBlobId, outcomes);

    // Step 2: Submit to blockchain as early resolution
    const evidenceSummary = `AI Verification: ${resolution.reasoning.substring(0, 100)}...`;
    const txDigest = await this.submitEarlyResolution(resolution, evidenceSummary);

    const responseTime = Date.now() - startTime;

    return { resolution, txDigest, responseTime };
  }

  /**
   * Submit early resolution to blockchain
   * Calls early_resolution::resolve_early which bypasses time checks
   */
  async submitEarlyResolution(
    result: ResolutionResult,
    evidenceSummary: string,
    clockId: string = '0x6'
  ): Promise<string> {
    console.log(`📤 [Nautilus] Submitting EARLY resolution to blockchain`);

    const tx = new Transaction();

    // Determine winning outcome index
    let winningOutcome: number;
    if (result.winning_outcome_index !== undefined && result.winning_outcome_index !== null) {
      winningOutcome = result.winning_outcome_index;
      console.log(`   Type: Multi-Outcome (Index: ${winningOutcome})`);
    } else {
      // Binary: true (YES) = 0, false (NO) = 1
      winningOutcome = result.outcome ? 0 : 1;
      console.log(`   Type: Binary (Outcome: ${result.outcome ? 'YES' : 'NO'} = Index ${winningOutcome})`);
    }

    // Call early_resolution::resolve_early
    tx.moveCall({
      target: `${this.packageId}::early_resolution::resolve_early`,
      arguments: [
        tx.object(result.market_id),
        tx.object(clockId),
        tx.pure.u64(winningOutcome),
        tx.pure.string(evidenceSummary),
        tx.object(this.oracleCapId),
      ],
    });

    const txResult = await this.suiClient.signAndExecuteTransaction({
      transaction: tx,
      signer: this.keypair,
      options: {
        showEffects: true,
        showObjectChanges: true,
      },
    });

    if (txResult.effects?.status?.status !== 'success') {
      throw new Error(`Transaction failed: ${txResult.effects?.status?.error}`);
    }

    console.log(`✅ [Nautilus] Early resolution submitted: ${txResult.digest}`);

    return txResult.digest;
  }

  /**
   * Get enclave status and measurements
   */
  async getEnclaveStatus(): Promise<any> {
    const response = await this.client.get('/enclave/status');
    return response.data;
  }

  /**
   * Get enclave console logs
   */
  async getEnclaveLogs(): Promise<{ enclave_id: string; logs: string }> {
    const response = await this.client.get('/enclave/logs');
    return response.data;
  }

  // ==================== Admin Functions ====================

  /**
   * Register the enclave's public key on-chain
   * Requires AdminCapability
   */
  async registerEnclaveKey(adminCapId: string): Promise<string> {
    console.log('🔐 [Nautilus] Registering enclave key on-chain');

    // 1. Get attestation from enclave to extract public key
    const attestation = await this.getAttestation();
    const publicKeyBytes = Array.from(Buffer.from(attestation.public_key, 'base64'));
    const attestationBytes = Array.from(Buffer.from(attestation.attestation_document, 'base64'));

    const tx = new Transaction();

    tx.moveCall({
      target: `${this.packageId}::nautilus_oracle::register_enclave_key`,
      arguments: [
        tx.object(this.registryId),
        tx.pure.vector('u8', publicKeyBytes),
        tx.pure.vector('u8', attestationBytes),
        tx.object(adminCapId),
      ],
    });

    const result = await this.suiClient.signAndExecuteTransaction({
      transaction: tx,
      signer: this.keypair,
      options: {
        showEffects: true,
      },
    });

    if (result.effects?.status?.status !== 'success') {
      throw new Error(`Transaction failed: ${result.effects?.status?.error}`);
    }

    console.log(`✅ [Nautilus] Enclave key registered: ${result.digest}`);
    return result.digest;
  }

  /**
   * Update expected PCR values for the enclave
   * Requires AdminCapability
   */
  async updatePcrValues(
    adminCapId: string,
    pcr0: string, // Hex string
    pcr1: string, // Hex string
    pcr2: string  // Hex string
  ): Promise<string> {
    console.log('🔐 [Nautilus] Updating PCR values on-chain');

    const tx = new Transaction();

    // Helper to convert hex string to byte array
    const hexToBytes = (hex: string) => {
      const bytes = [];
      for (let c = 0; c < hex.length; c += 2)
        bytes.push(parseInt(hex.substr(c, 2), 16));
      return bytes;
    };

    tx.moveCall({
      target: `${this.packageId}::nautilus_oracle::update_pcr_values`,
      arguments: [
        tx.object(this.registryId),
        tx.pure.vector('u8', hexToBytes(pcr0)),
        tx.pure.vector('u8', hexToBytes(pcr1)),
        tx.pure.vector('u8', hexToBytes(pcr2)),
        tx.object(adminCapId),
      ],
    });

    const result = await this.suiClient.signAndExecuteTransaction({
      transaction: tx,
      signer: this.keypair,
      options: {
        showEffects: true,
      },
    });

    if (result.effects?.status?.status !== 'success') {
      throw new Error(`Transaction failed: ${result.effects?.status?.error}`);
    }

    console.log(`✅ [Nautilus] PCR values updated: ${result.digest}`);
    return result.digest;
  }

  /**
   * Create a new enclave registry
   * Requires AdminCapability
   */
  async createEnclaveRegistry(
    adminCapId: string,
    pcr0: string,
    pcr1: string,
    pcr2: string
  ): Promise<string> {
    console.log('🔐 [Nautilus] Creating new enclave registry');

    const tx = new Transaction();
    const hexToBytes = (hex: string) => {
      const bytes = [];
      for (let c = 0; c < hex.length; c += 2)
        bytes.push(parseInt(hex.substr(c, 2), 16));
      return bytes;
    };

    tx.moveCall({
      target: `${this.packageId}::nautilus_oracle::create_enclave_registry`,
      arguments: [
        tx.pure.vector('u8', hexToBytes(pcr0)),
        tx.pure.vector('u8', hexToBytes(pcr1)),
        tx.pure.vector('u8', hexToBytes(pcr2)),
        tx.object(adminCapId),
      ],
    });

    const result = await this.suiClient.signAndExecuteTransaction({
      transaction: tx,
      signer: this.keypair,
      options: {
        showEffects: true,
        showObjectChanges: true,
      },
    });

    if (result.effects?.status?.status !== 'success') {
      throw new Error(`Transaction failed: ${result.effects?.status?.error}`);
    }

    console.log(`✅ [Nautilus] Registry created: ${result.digest}`);
    return result.digest;
  }
}

/**
 * Factory function to create Nautilus Oracle Service
 */
export function createNautilusOracleService(
  suiClient: SuiClient,
  keypair: Ed25519Keypair
): NautilusOracleService | null {
  const proxyUrl = process.env.NAUTILUS_PROXY_URL;
  const packageId = process.env.PACKAGE_ID;
  const oracleCapId = process.env.NAUTILUS_ORACLE_CAP_ID;
  const registryId = process.env.NAUTILUS_REGISTRY_ID;

  if (!proxyUrl || !packageId || !oracleCapId || !registryId) {
    console.log('ℹ️  Nautilus oracle not configured (missing env vars)');
    return null;
  }

  console.log('🔐 Initializing Nautilus Oracle Service');
  console.log(`   Proxy: ${proxyUrl}`);
  console.log(`   Registry: ${registryId}`);

  return new NautilusOracleService(
    proxyUrl,
    suiClient,
    keypair,
    packageId,
    oracleCapId,
    registryId
  );
}
