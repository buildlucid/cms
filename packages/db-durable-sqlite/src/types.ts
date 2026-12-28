import type { DatabaseAdapterOptionsFactory } from "@lucidcms/core/types";
import type { LucidSqlite } from "./worker.js";

/** Selects one SQLite database in a Durable Object namespace. */
export type DurableSqliteAdapterOptions = {
	/** Namespace binding. Defaults to LUCID_DB. */
	binding?: string;
	/** A lower storage limit in bytes for diagnostics and warnings. The host enforces writes. */
	maxDatabaseBytes?: number;
	/** Stable object name. Changing it selects another database. Defaults to lucid. */
	name?: string;
	/** Another Worker exporting LucidSqlite, for a shared database. */
	worker?: string;
	/** Where Cloudflare creates the database. Only a new database uses it, as an object's location is fixed on first use. */
	locationHint?: DurableObjectLocationHint;
	/**
	 * Stores and processes the database only inside this jurisdiction. A jurisdiction has its own objects, so setting or
	 * changing it selects another database, and every Worker sharing the database must set the same one. Local
	 * development ignores it and logs a warning, as workerd doesn't implement jurisdictions.
	 */
	jurisdiction?: DurableObjectJurisdiction;
};

/** Resolves the options from parsed environment values, once for the build and again for each connection. */
export type DurableSqliteAdapterOptionsFactory =
	DatabaseAdapterOptionsFactory<DurableSqliteAdapterOptions>;

/** Where the database object lives, which every route to it applies. */
export type DurableSqlitePlacement = Pick<
	DurableSqliteAdapterOptions,
	"locationHint" | "jurisdiction"
>;

/** The platform assigns one permanent Worker name and database per site environment. */
export type PlatformSite = DurableSqlitePlacement & { site: string };

/** The RPC stub for one named LucidSqlite object, or the session Lucid Hosting gives a site in its place. */
export type DurableSqliteDatabase = DurableObjectStub<LucidSqlite> & {
	/** Only Lucid Hosting's sessions have this. */
	markContentChanged?(tags?: string[]): Promise<void>;
};
