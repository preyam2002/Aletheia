/**
 * Nautilus Oracle API Routes
 * Endpoints for managing and monitoring the AWS Nitro Enclave-based oracle
 */

import express, { Request, Response } from 'express';
import { SuiClient } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { createNautilusOracleService, NautilusOracleService } from '../services/nautilusOracleService';
import { initializeAutoDistributionService, getAutoDistributionService } from '../services/autoDistributionService';
import { initializeOracleReputationService, getOracleReputationService } from '../services/oracleReputationService';

const router = express.Router();

// Initialize service (will be null if not configured)
let nautilusService: NautilusOracleService | null = null;

export function initializeNautilusOracle(suiClient: SuiClient, keypair: Ed25519Keypair) {
  const packageId = process.env.PACKAGE_ID;
  
  if (!packageId) {
    console.warn('⚠️  PACKAGE_ID not set, skipping Nautilus oracle and distribution service initialization');
    return false;
  }

  nautilusService = createNautilusOracleService(suiClient, keypair);
  
  // Also initialize auto-distribution service with same credentials
  initializeAutoDistributionService(suiClient, keypair, packageId);
  
  // Initialize oracle reputation service
  initializeOracleReputationService(suiClient, keypair, packageId);
  
  return nautilusService !== null;
}

export function getNautilusOracleService() {
  return nautilusService;
}

// Re-export for convenience
export { getAutoDistributionService, getOracleReputationService };

// Middleware to check if Nautilus oracle is enabled
function requireNautilus(req: Request, res: Response, next: () => void) {
  if (!nautilusService) {
    return res.status(503).json({
      error: 'Nautilus oracle not configured',
      message: 'Set NAUTILUS_PROXY_URL, NAUTILUS_ORACLE_CAP_ID, and NAUTILUS_REGISTRY_ID in environment'
    });
  }
  next();
}

/**
 * GET /api/nautilus/health
 * Check Nautilus oracle health (proxy + enclave)
 */
router.get('/health', requireNautilus, async (req: Request, res: Response) => {
  try {
    const health = await nautilusService!.checkHealth();
    res.json(health);
  } catch (error) {
    res.status(503).json({
      error: 'Health check failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/nautilus/attestation
 * Get attestation document from enclave
 */
router.get('/attestation', requireNautilus, async (req: Request, res: Response) => {
  try {
    const attestation = await nautilusService!.getAttestation();
    res.json(attestation);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get attestation',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/nautilus/resolve
 * Resolve a market with attestation verification
 *
 * Body: { marketId, claim, evidenceBlobId }
 */
router.post('/resolve', requireNautilus, async (req: Request, res: Response) => {
  try {
    const { marketId, claim, evidenceBlobId } = req.body;

    if (!marketId || !claim || !evidenceBlobId) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['marketId', 'claim', 'evidenceBlobId']
      });
    }

    const resolution = await nautilusService!.resolveMarket(marketId, claim, evidenceBlobId);
    res.json(resolution);
  } catch (error) {
    console.error('Nautilus resolution failed:', error);
    res.status(500).json({
      error: 'Resolution failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/nautilus/resolve-and-submit
 * Resolve a market and submit to blockchain with attestation
 *
 * Body: { marketId, claim, evidenceBlobId }
 */
router.post('/resolve-and-submit', requireNautilus, async (req: Request, res: Response) => {
  try {
    const { marketId, claim, evidenceBlobId } = req.body;

    if (!marketId || !claim || !evidenceBlobId) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['marketId', 'claim', 'evidenceBlobId']
      });
    }

    const result = await nautilusService!.resolveAndSubmit(marketId, claim, evidenceBlobId);
    res.json(result);
  } catch (error) {
    console.error('Nautilus resolve and submit failed:', error);
    res.status(500).json({
      error: 'Resolution and submission failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/nautilus/enclave/status
 * Get enclave status and measurements
 */
router.get('/enclave/status', requireNautilus, async (req: Request, res: Response) => {
  try {
    const status = await nautilusService!.getEnclaveStatus();
    res.json(status);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get enclave status',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/nautilus/enclave/logs
 * Get enclave console logs
 */
router.get('/enclave/logs', requireNautilus, async (req: Request, res: Response) => {
  try {
    const logs = await nautilusService!.getEnclaveLogs();
    res.json(logs);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get enclave logs',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/nautilus/compare
 * Compare Nautilus oracle result with traditional oracle (for validation)
 *
 * Body: { marketId, claim, evidenceBlobId, traditionalResult: { outcome, confidence } }
 */
router.post('/compare', requireNautilus, async (req: Request, res: Response) => {
  try {
    const { marketId, claim, evidenceBlobId, traditionalResult } = req.body;

    if (!marketId || !claim || !evidenceBlobId || !traditionalResult) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['marketId', 'claim', 'evidenceBlobId', 'traditionalResult']
      });
    }

    const comparison = await nautilusService!.compareOracles(
      marketId,
      claim,
      evidenceBlobId,
      traditionalResult
    );

    res.json(comparison);
  } catch (error) {
    res.status(500).json({
      error: 'Comparison failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/nautilus/admin/register-key
 * Register enclave public key on-chain
 */
router.post('/admin/register-key', requireNautilus, async (req: Request, res: Response) => {
  try {
    const adminCapId = process.env.NAUTILUS_ADMIN_CAP_ID;
    if (!adminCapId) {
      return res.status(500).json({ error: 'NAUTILUS_ADMIN_CAP_ID not configured' });
    }

    const digest = await nautilusService!.registerEnclaveKey(adminCapId);
    res.json({ digest });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to register enclave key',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/nautilus/admin/update-pcrs
 * Update expected PCR values on-chain
 */
router.post('/admin/update-pcrs', requireNautilus, async (req: Request, res: Response) => {
  try {
    const { pcr0, pcr1, pcr2 } = req.body;
    const adminCapId = process.env.NAUTILUS_ADMIN_CAP_ID;

    if (!adminCapId) {
      return res.status(500).json({ error: 'NAUTILUS_ADMIN_CAP_ID not configured' });
    }
    if (!pcr0 || !pcr1 || !pcr2) {
      return res.status(400).json({ error: 'Missing PCR values (pcr0, pcr1, pcr2)' });
    }

    const digest = await nautilusService!.updatePcrValues(adminCapId, pcr0, pcr1, pcr2);
    res.json({ digest });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to update PCR values',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/nautilus/admin/create-registry
 * Create new enclave registry
 */
router.post('/admin/create-registry', requireNautilus, async (req: Request, res: Response) => {
  try {
    const { pcr0, pcr1, pcr2 } = req.body;
    const adminCapId = process.env.NAUTILUS_ADMIN_CAP_ID;

    if (!adminCapId) {
      return res.status(500).json({ error: 'NAUTILUS_ADMIN_CAP_ID not configured' });
    }
    if (!pcr0 || !pcr1 || !pcr2) {
      return res.status(400).json({ error: 'Missing PCR values (pcr0, pcr1, pcr2)' });
    }

    const digest = await nautilusService!.createEnclaveRegistry(adminCapId, pcr0, pcr1, pcr2);
    res.json({ digest });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create registry',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
