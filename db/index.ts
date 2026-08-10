import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalDb = globalThis as unknown as { postgresClient?: ReturnType<typeof postgres> };

function getClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured");
  if (!globalDb.postgresClient) {
    const sslSetting = process.env.DATABASE_SSL?.trim().toLowerCase();
    const hostname = new URL(connectionString).hostname.toLowerCase();
    const localDatabase = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    const ssl = sslSetting === "require" ? "require" : sslSetting === "disable" ? false : localDatabase ? false : "require";
    globalDb.postgresClient = postgres(connectionString, {
      max: process.env.NODE_ENV === "production" ? 10 : 1,
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false,
      ssl,
    });
  }
  return globalDb.postgresClient;
}

export function getDb() {
  return drizzle(getClient(), { schema });
}
