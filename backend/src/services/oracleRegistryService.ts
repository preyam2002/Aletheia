import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';

const NETWORK = (process.env.SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';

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

    const fields = (object.data.content as { fields: Record<string, unknown> }).fields;

    return {
      oracle_address: String(fields.oracle_address || ''),
      total_resolutions: parseInt(String(fields.total_resolutions || '0')),
      correct_resolutions: parseInt(String(fields.correct_resolutions || '0')),
      incorrect_resolutions: parseInt(String(fields.incorrect_resolutions || '0')),
      calibration_score: parseInt(String(fields.calibration_score || '0')),
      average_response_time_ms: parseInt(String(fields.average_response_time_ms || '0')),
      stake_amount: parseInt(String(fields.stake_amount || '0')),
      slashed_amount: parseInt(String(fields.slashed_amount || '0')),
      reputation_score: parseInt(String(fields.reputation_score || '0')),
      created_at: parseInt(String(fields.created_at || '0')),
      last_updated: parseInt(String(fields.last_updated || '0')),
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

    const fields = (registry.data.content as { fields: Record<string, unknown> }).fields;
    const oraclesTable = fields.oracles as { fields: { id: { id: string } } };
    const tableId = oraclesTable.fields.id.id;

    // Directly query the dynamic field for this oracle address
    // No need to iterate through all fields
    try {
      const fieldData = await suiClient.getDynamicFieldObject({
        parentId: tableId,
        name: {
          type: 'address',
          value: oracleAddress,
        },
      });

      if (fieldData.data && fieldData.data.content?.dataType === 'moveObject') {
        const value = (fieldData.data.content as { fields: Record<string, unknown> }).fields.value as string;
        return value;
      }
    } catch (error) {
      // Oracle not found in registry - this is expected for unregistered oracles
      // Return null instead of throwing
      return null;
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
