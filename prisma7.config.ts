import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Use DIRECT_URL (Supabase direct port 5432) for Prisma CLI migrations;
    // fall back to DATABASE_URL if only a single connection string is provided.
    url: process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"],
  },
});
