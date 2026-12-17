import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";

type GlobalWithPrisma = typeof globalThis & {
  __rosteriqPrisma?: PrismaClient;
};

export type { PrismaClient, Prisma };
export type PrismaTransactionClient = Prisma.TransactionClient;

// A bounded admission window for the three Phase 4 operations that have
// repeatedly hit P2028 at transaction startup. Prisma's default is 2 seconds;
// 5 seconds adds room for short Supabase pooler queues without extending the
// transaction's execution timeout or changing other transactions.
export const PHASE4_TRANSACTION_MAX_WAIT_MS = 5_000;

function logPostgresConnectionError(event: string, error: Error): void {
  const code = "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;

  // Deliberately omit the message, connection details, and SQL.
  console.error(`[RosterIQ PostgreSQL ${event}]`, {
    name: error.name,
    code,
  });
}

/**
 * Returns the singleton PrismaClient configured with the Supabase pooled
 * connection string via @prisma/adapter-pg.
 */
export function getPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Copy .env.example to .env and provide your Supabase PostgreSQL connection strings.",
    );
  }

  const globalForPrisma = globalThis as GlobalWithPrisma;
  if (!globalForPrisma.__rosteriqPrisma) {
    const adapter = new PrismaPg(
      { connectionString },
      {
        onPoolError: (error) => logPostgresConnectionError("pool error", error),
        onConnectionError: (error) =>
          logPostgresConnectionError("connection error", error),
      },
    );
    globalForPrisma.__rosteriqPrisma = new PrismaClient({ adapter });
  }

  return globalForPrisma.__rosteriqPrisma;
}
