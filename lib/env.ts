/**
 * Non-secret environment readiness checks for server components and services.
 */
export interface DatabaseEnvStatus {
  hasPooledUrl: boolean;
  hasDirectUrl: boolean;
  isConfigured: boolean;
}

export function getDatabaseEnvStatus(): DatabaseEnvStatus {
  const hasPooledUrl = Boolean(process.env.DATABASE_URL?.trim());
  const hasDirectUrl = Boolean(process.env.DIRECT_URL?.trim());

  return {
    hasPooledUrl,
    hasDirectUrl,
    isConfigured: hasPooledUrl && hasDirectUrl,
  };
}
