import type { HostedBindings } from "@lucidcms/cloudflare/types";

export const ADAPTER_KEY = "durable-sqlite";
export const DEFAULT_BINDING = "LUCID_DB" satisfies keyof HostedBindings;
/** The binding to the private service Lucid Hosting gives each site. Sites hosted elsewhere have none. */
export const PLATFORM_BINDING = "LUCID_PLATFORM" satisfies keyof HostedBindings;
export const DEFAULT_DATABASE = "lucid";
export const DATABASE_EXPORT = "LucidSqlite";
export const MAX_QUERY_PARAMETERS = 100;
export const MAX_LIKE_PATTERN_BYTES = 50;
export const MAX_SQL_STRING_BYTES = 8_000_000;
export const MAX_COMPOUND_SELECTS = 5;

export const MAX_DATABASE_BYTES = 10_000_000_000;

export const TRANSACTION_TIMEOUT_MS = 25_000;
