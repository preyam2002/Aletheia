"use client";

import { useState, useEffect } from "react";
import { suiClient } from "@/lib/suiClient";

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
  accuracy: number;
}

interface UseOracleReputationOptions {
  oracleId?: string;
  oracleReputationId?: string;
  enabled?: boolean;
}

export function useOracleReputation({
  oracleId,
  oracleReputationId,
  enabled = true,
}: UseOracleReputationOptions) {
  const [reputation, setReputation] = useState<OnChainOracleReputation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const fetchReputation = async () => {
      if (!oracleId && !oracleReputationId) {
        setError("Either oracleId or oracleReputationId is required");
        return;
      }

      setLoading(true);
      setError(null);

      try {
        // If we have the reputation ID, fetch directly from chain
        if (oracleReputationId) {
          const object = await suiClient.getObject({
            id: oracleReputationId,
            options: {
              showContent: true,
            },
          });

          if (!object.data || object.data.content?.dataType !== "moveObject") {
            throw new Error("Oracle reputation not found on-chain");
          }

          const fields = (object.data.content as any).fields;

          const onChainRep: OnChainOracleReputation = {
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
            accuracy:
              parseInt(fields.total_resolutions) > 0
                ? (parseInt(fields.correct_resolutions) /
                    parseInt(fields.total_resolutions)) *
                  100
                : 0,
          };

          setReputation(onChainRep);
        } else if (oracleId) {
          // Fetch from backend API which will query on-chain
          const registryId = process.env.NEXT_PUBLIC_ORACLE_REGISTRY_ID;
          if (!registryId) {
            throw new Error("ORACLE_REGISTRY_ID not set in environment");
          }

          const response = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/api/oracles/${oracleId}/onchain-reputation?registryId=${registryId}`
          );

          if (!response.ok) {
            throw new Error("Failed to fetch oracle reputation from backend");
          }

          const data = await response.json();
          setReputation(data.onChainReputation);
        }
      } catch (err) {
        console.error("Error fetching oracle reputation:", err);
        setError(err instanceof Error ? err.message : "Failed to fetch reputation");
        setReputation(null);
      } finally {
        setLoading(false);
      }
    };

    fetchReputation();
  }, [oracleId, oracleReputationId, enabled]);

  return { reputation, loading, error };
}

/**
 * Hook to sync oracle with backend
 */
export function useSyncOracle() {
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncOracle = async (oracleId: string) => {
    setSyncing(true);
    setError(null);

    try {
      const registryId = process.env.NEXT_PUBLIC_ORACLE_REGISTRY_ID;
      if (!registryId) {
        throw new Error("ORACLE_REGISTRY_ID not set in environment");
      }

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/oracles/${oracleId}/sync-onchain`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ registryId }),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to sync oracle with backend");
      }

      const data = await response.json();
      return data.oracle;
    } catch (err) {
      console.error("Error syncing oracle:", err);
      setError(err instanceof Error ? err.message : "Failed to sync oracle");
      throw err;
    } finally {
      setSyncing(false);
    }
  };

  return { syncOracle, syncing, error };
}
