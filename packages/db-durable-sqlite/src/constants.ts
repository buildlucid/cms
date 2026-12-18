export const ADAPTER_KEY = "durable-sqlite";
export const DEFAULT_BINDING = "LUCID_DB";
export const DEFAULT_DATABASE = "lucid";
export const DATABASE_EXPORT = "LucidSqlite";
export const MAX_QUERY_PARAMETERS = 100;
export const MAX_LIKE_PATTERN_BYTES = 50;
export const MAX_SQL_STRING_BYTES = 8_000_000;
export const MAX_COMPOUND_SELECTS = 5;

// Cloudflare limits a SQLite-backed Durable Object to 10 GB on Workers Paid, counting 1 GB as 1,000,000,000 bytes.
export const MAX_DATABASE_BYTES = 10_000_000_000;

// Leave time to roll back before Cloudflare resets a blocked object.
export const TRANSACTION_TIMEOUT_MS = 25_000;
