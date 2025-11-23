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
    evidenceBlobId: string
  ): Promise<ResolutionResult> {
    console.log(`🔐 [Nautilus] Processing attestation-verified resolution for ${marketId}`);

    const response = await this.client.post<ResolutionResult>('/resolve', {
      market_id: marketId,
      claim,
      evidence_blob_id: evidenceBlobId,
    });

    console.log(`✅ [Nautilus] Resolution complete: ${response.data.outcome}`);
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

    // Call resolve_market_with_attestation or resolve_binary_market_with_attestation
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
    evidenceBlobId: string
  ): Promise<{ resolution: ResolutionResult; txDigest: string }> {
    // Step 1: Get attestation-verified resolution from enclave
    const resolution = await this.resolveMarket(marketId, claim, evidenceBlobId);

    // Step 2: Submit to blockchain with attestation
    const txDigest = await this.submitAttestationResolution(resolution);

    return { resolution, txDigest };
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
