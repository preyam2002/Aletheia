/**
 * Hook to get treasury ID from environment
 */
export function useTreasury() {
  const treasuryId = process.env.NEXT_PUBLIC_TREASURY_ID || null;

  return {
    treasuryId,
  };
}
