export function formatCoveragePercentage(coveragePercentage: number | null): string {
  return coveragePercentage === null ? "N/A" : `${coveragePercentage}%`;
}
