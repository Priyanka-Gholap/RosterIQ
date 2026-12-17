import { getDatabaseEnvStatus } from "@/lib/env";
import type { SystemReadinessSummary } from "@/types/domain";

/**
 * Reports actual foundation readiness without querying unmigrated tables
 * or fabricating operational metrics.
 */
export function getSystemReadiness(): SystemReadinessSummary {
  const dbStatus = getDatabaseEnvStatus();

  return {
    environment: process.env.NODE_ENV ?? "development",
    databaseConfigured: dbStatus.isConfigured,
    pooledConnectionPresent: dbStatus.hasPooledUrl,
    directConnectionPresent: dbStatus.hasDirectUrl,
    schedulingEngineStatus: "implemented",
  };
}
