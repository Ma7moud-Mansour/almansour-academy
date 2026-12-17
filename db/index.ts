import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Pools = Partial<Record<"postgresClient" | "campusClient", ReturnType<typeof postgres>>>;
const globalDb = globalThis as unknown as Pools;

function pool(key: keyof Pools) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured");
  if (!globalDb[key]) {
    const sslSetting = process.env.DATABASE_SSL?.trim().toLowerCase();
    const hostname = new URL(connectionString).hostname.toLowerCase();
    const localDatabase = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    const ssl = sslSetting === "require" ? "require" : sslSetting === "disable" ? false : localDatabase ? false : "require";
    globalDb[key] = postgres(connectionString, {
      max: process.env.NODE_ENV === "production" ? (key === "campusClient" ? 4 : 10) : 1,
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false,
      ...(key === "campusClient" ? { connection: { TimeZone: "Africa/Cairo" } } : {}),
      ssl,
    });
  }
  return globalDb[key];
}

// Drizzle installs different JSON and timestamp codecs on its driver instance.
export const getClient = () => pool("campusClient");

function createDatabase() {
  return drizzle(pool("postgresClient"), { schema });
}

// Keep the schema/codec mapping with the pool. Results and transactions stay request-local.
let database: ReturnType<typeof createDatabase> | undefined;
export function getDb() {
  return database ??= createDatabase();
}
