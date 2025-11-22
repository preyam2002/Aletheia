/**
 * Shared utility functions for market-related components
 */

/**
 * Format time remaining in milliseconds to a human-readable string
 */
export function formatTimeRemaining(ms: number): string {
  if (ms <= 0) return "Closed";
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * Format probability from basis points (0-10000) to percentage string
 */
export function formatProbability(prob: number): string {
  return `${(prob / 100).toFixed(1)}%`;
}

/**
 * Format probability from percentage (0-100) to string
 */
export function formatProbabilityPercent(prob: number): string {
  return `${prob.toFixed(1)}%`;
}

/**
 * Get color class for outcome index (for multi-outcome markets)
 */
export function getOutcomeColor(index: number): string {
  const colors = [
    "bg-blue-500",
    "bg-green-500",
    "bg-purple-500",
    "bg-orange-500",
    "bg-pink-500",
    "bg-yellow-500",
    "bg-red-500",
    "bg-cyan-500",
    "bg-indigo-500",
    "bg-teal-500",
  ];
  return colors[index % colors.length];
}

/**
 * Get border/background color class for outcome index (for trading panels)
 */
export function getOutcomeBorderColor(index: number): string {
  const colors = [
    "border-blue-500 bg-blue-500/10",
    "border-green-500 bg-green-500/10",
    "border-purple-500 bg-purple-500/10",
    "border-orange-500 bg-orange-500/10",
    "border-pink-500 bg-pink-500/10",
    "border-yellow-500 bg-yellow-500/10",
    "border-red-500 bg-red-500/10",
    "border-cyan-500 bg-cyan-500/10",
    "border-indigo-500 bg-indigo-500/10",
    "border-teal-500 bg-teal-500/10",
  ];
  return colors[index % colors.length];
}

