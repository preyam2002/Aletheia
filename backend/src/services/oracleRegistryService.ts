import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';

const NETWORK = (process.env.SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';
const PACKAGE_ID = process.env.PACKAGE_ID || '';

export const suiClient = new SuiClient({
  url: process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK),
});

export interface OnChainOracleReputation {
  oracle_address: string;
  total_resolutions: number;
  correct_resolutions: number;
  incorrect_resolutions: number;
  calibration_score: number;
  average_response_time_ms: number;
  stake_amount: number;
  slashed_amount: number;
  reputation_score: number;
  created_at: number;
  last_updated: number;
}

/**
 * Fetch on-chain oracle reputation from OracleRegistry
 */
export async function fetchOnChainOracleReputation(
  oracleReputationId: string
): Promise<OnChainOracleReputation | null> {
  try {
    const object = await suiClient.getObject({
      id: oracleReputationId,
      options: {
        showContent: true,
      },
    });

    if (!object.data || object.data.content?.dataType !== 'moveObject') {
      return null;
    }

    const fields = (object.data.content as any).fields;

    return {
      oracle_address: fields.oracle_address,
      total_resolutions: parseInt(fields.total_resolutions),
      correct_resolutions: parseInt(fields.correct_resolutions),
      incorrect_resolutions: parseInt(fields.incorrect_resolutions),
      calibration_score: parseInt(fields.calibration_score),
      average_response_time_ms: parseInt(fields.average_response_time_ms),
      stake_amount: parseInt(fields.stake_amount),
      slashed_amount: parseInt(fields.slashed_amount),
      reputation_score: parseInt(fields.reputation_score),
      created_at: parseInt(fields.created_at),
      last_updated: parseInt(fields.last_updated),
    };
  } catch (error) {
    console.error('Error fetching on-chain oracle reputation:', error);
    return null;
  }
}

/**
 * Query OracleRegistry for an oracle's reputation ID by address
 */
export async function getOracleReputationId(
  registryId: string,
  oracleAddress: string
): Promise<string | null> {
  try {
    const registry = await suiClient.getObject({
      id: registryId,
      options: {
        showContent: true,
      },
    });

    if (!registry.data || registry.data.content?.dataType !== 'moveObject') {
      return null;
    }

    const fields = (registry.data.content as any).fields;
    const oraclesTable = fields.oracles;

    // Query the dynamic field for this oracle address
    const dynamicFields = await suiClient.getDynamicFields({
      parentId: oraclesTable.fields.id.id,
    });

    for (const field of dynamicFields.data) {
      const fieldData = await suiClient.getDynamicFieldObject({
        parentId: oraclesTable.fields.id.id,
        name: {
          type: 'address',
          value: oracleAddress,
        },
      });

      if (fieldData.data && fieldData.data.content?.dataType === 'moveObject') {
        const value = (fieldData.data.content as any).fields.value;
        return value;
      }
    }

    return null;
  } catch (error) {
    console.error('Error getting oracle reputation ID:', error);
    return null;
  }
}

/**
 * Get full oracle reputation data from chain by oracle address
 */
export async function getOracleReputationByAddress(
  registryId: string,
  oracleAddress: string
): Promise<OnChainOracleReputation | null> {
  const reputationId = await getOracleReputationId(registryId, oracleAddress);
  if (!reputationId) {
    return null;
  }

  return fetchOnChainOracleReputation(reputationId);
}

/**
 * Calculate accuracy percentage from on-chain data
 */
export function calculateAccuracy(reputation: OnChainOracleReputation): number {
  if (reputation.total_resolutions === 0) {
    return 0;
  }
  return (reputation.correct_resolutions / reputation.total_resolutions) * 100;
}
