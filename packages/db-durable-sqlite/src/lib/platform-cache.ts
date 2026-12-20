const CACHE_GENERATION = "lucid:cache-generation";
const MAX_SCOPES = 16;
const MAX_SNAPSHOT_LENGTH = 65_536;

/** A synchronous, bounded, read-only projection of all data used by a managed route. */
export type CacheSnapshot = (sql: SqlStorage) => string | null;

type Scope = { snapshot: string; generation: string };

const snapshot = (read: CacheSnapshot, sql: SqlStorage) => {
	try {
		const value = read(sql);
		return typeof value === "string" && value.length <= MAX_SNAPSHOT_LENGTH
			? value
			: null;
	} catch {
		return null;
	}
};

/** Only the site generation survives a restart. Cold scopes always receive fresh keys. */
export default class PlatformCache {
	readonly #storage: DurableObjectStorage;
	readonly #scopes = new Map<CacheSnapshot, Scope>();

	constructor(storage: DurableObjectStorage) {
		this.#storage = storage;
	}

	#rotate() {
		const generation = crypto.randomUUID();
		this.#storage.kv.put(CACHE_GENERATION, generation);
		return generation;
	}

	reset() {
		this.#scopes.clear();
		this.#rotate();
	}

	generation() {
		return this.#storage.kv.get<string>(CACHE_GENERATION) ?? this.#rotate();
	}

	scopedGeneration(read: CacheSnapshot) {
		const scope = this.#scopes.get(read);
		if (scope) return scope.generation;
		if (this.#scopes.size >= MAX_SCOPES) return this.generation();

		const value = snapshot(read, this.#storage.sql);
		if (value === null) return this.generation();

		const generation = crypto.randomUUID();
		this.#scopes.set(read, { snapshot: value, generation });
		return generation;
	}

	// https://www.sqlite.org/lang_corefunc.html#total_changes
	#changes() {
		return this.#storage.sql
			.exec<{ count: number }>("SELECT total_changes() AS count")
			.one().count;
	}

	/** Compare once at outer commit, including direct SQL, triggers and savepoints. */
	trackWrites() {
		const before = this.#changes();
		return () => {
			if (this.#changes() === before) return;

			this.#rotate();
			for (const [read, scope] of this.#scopes) {
				if (snapshot(read, this.#storage.sql) !== scope.snapshot) {
					this.#scopes.delete(read);
				}
			}
		};
	}
}
