export const ADAPTER_KEY = "durable-sqlite";
export const DEFAULT_BINDING = "LUCID_DB";
export const DEFAULT_DATABASE = "lucid";
export const DATABASE_EXPORT = "LucidSqlite";
export const MAX_QUERY_PARAMETERS = 100;
export const MAX_LIKE_PATTERN_BYTES = 50;
export const MAX_SQL_STRING_BYTES = 8_000_000;
export const MAX_COMPOUND_SELECTS = 5;

// Leave time to roll back before Cloudflare resets a blocked object.
export const TRANSACTION_TIMEOUT_MS = 25_000;
