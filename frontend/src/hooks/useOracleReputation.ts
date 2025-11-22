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
            // Oracle reputation not found - this is expected for unregistered oracles
            setReputation(null);
            setError(null); // Clear error since this is expected
            return;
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
          const apiUrl = process.env.NEXT_PUBLIC_API_URL;
          const registryId = process.env.NEXT_PUBLIC_ORACLE_REGISTRY_ID;
          
          if (!apiUrl) {
            throw new Error("NEXT_PUBLIC_API_URL not set in environment");
          }
          
          if (!registryId) {
            throw new Error("ORACLE_REGISTRY_ID not set in environment");
          }

          const response = await fetch(
            `${apiUrl}/api/oracles/${oracleId}/onchain-reputation?registryId=${registryId}`
          );

          if (!response.ok) {
            // If oracle not found on-chain (404), this is expected for unregistered oracles
            // Don't throw error, just set reputation to null and let component use fallback props
            if (response.status === 404) {
              setReputation(null);
              setError(null); // Clear error since this is expected
              return;
            }
            
            // For other errors, log but don't throw
            let errorMessage = "Failed to fetch oracle reputation from backend";
            try {
              const errorData = await response.json();
              errorMessage = errorData.error || errorMessage;
            } catch {
              // If response is not JSON, use status text
              errorMessage = `${errorMessage} (${response.status}: ${response.statusText})`;
            }
            // Only set error for non-404 errors
            setError(errorMessage);
            setReputation(null);
            return;
          }

          const data = await response.json();
          setReputation(data.onChainReputation);
        }
      } catch (err) {
        // Only log non-404 errors (404 is expected for unregistered oracles)
        const errorMessage = err instanceof Error ? err.message : "Failed to fetch reputation";
        if (!errorMessage.includes("not found") && !errorMessage.includes("404")) {
          console.error("Error fetching oracle reputation:", err);
        }
        setError(errorMessage);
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
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;
      const registryId = process.env.NEXT_PUBLIC_ORACLE_REGISTRY_ID;
      
      if (!apiUrl) {
        throw new Error("NEXT_PUBLIC_API_URL not set in environment");
      }
      
      if (!registryId) {
        throw new Error("ORACLE_REGISTRY_ID not set in environment");
      }

      const response = await fetch(
        `${apiUrl}/api/oracles/${oracleId}/sync-onchain`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ registryId }),
        }
      );

      if (!response.ok) {
        let errorMessage = "Failed to sync oracle with backend";
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch {
          // If response is not JSON, use status text
          errorMessage = `${errorMessage} (${response.status}: ${response.statusText})`;
        }
        throw new Error(errorMessage);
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
