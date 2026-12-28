import mayWriteCustomTables from "../utils/may-write-custom-tables.js";

const CACHE_GENERATION = "lucid:cache-generation";
const CONTENT = "lucid:content";
const MAX_SCOPES = 16;
const MAX_SNAPSHOT_LENGTH = 65_536;
const MAX_TAGS_LENGTH = 65_536;

/** A synchronous, bounded, read-only projection of all data used by a managed route. */
export type CacheSnapshot = (sql: SqlStorage) => string | null;

type Scope = { snapshot: string; generation: string };
type Content = {
	generation: string;
	changes: number;
	tags: Map<string, number>;
};
export type TrackedWrites = ReturnType<PlatformCache["trackWrites"]>;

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

/** The site generation and content changes survive a restart. Cold scopes always receive fresh keys. */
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

	#content() {
		return this.#storage.kv.get<Content>(CONTENT) ?? this.#resetContent();
	}

	#resetContent() {
		const content: Content = {
			generation: crypto.randomUUID(),
			changes: 0,
			tags: new Map(),
		};
		this.#storage.kv.put(CONTENT, content);
		return content;
	}

	reset() {
		this.#scopes.clear();
		this.#rotate();
		this.#resetContent();
	}

	generation() {
		return this.#storage.kv.get<string>(CACHE_GENERATION) ?? this.#rotate();
	}

	contentGeneration() {
		return this.#content().generation;
	}

	lastContentChange(tags?: string[]) {
		const content = this.#content();
		if (!tags) return content.changes;
		return Math.max(0, ...tags.map((tag) => content.tags.get(tag) ?? 0));
	}

	/** Starts a new generation when all content may have changed, or the list is too long to read on every request. */
	markContentChanged(tags?: string[]) {
		if (!tags) {
			this.#resetContent();
			return;
		}
		const content = this.#content();
		content.changes++;
		for (const tag of tags) content.tags.set(tag, content.changes);
		if ([...content.tags.keys()].join().length > MAX_TAGS_LENGTH) {
			this.#resetContent();
		} else {
			this.#storage.kv.put(CONTENT, content);
		}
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

	/**
	 * Compare the site once at outer commit, including direct SQL, triggers and savepoints. Lucid names
	 * the content it changes. A statement that changes a custom table could change any of it.
	 */
	trackWrites() {
		const before = this.#changes();
		let anyContent = false;
		const tags = new Set<string>();
		return {
			run: <T>(statement: string, query: () => T) => {
				if (anyContent || !mayWriteCustomTables(statement)) return query();

				const start = this.#changes();
				const result = query();
				anyContent = this.#changes() !== start;
				return result;
			},
			markContentChanged: (changed?: string[]) => {
				if (!changed) anyContent = true;
				for (const tag of changed ?? []) tags.add(tag);
			},
			commit: () => {
				if (anyContent) this.markContentChanged();
				else if (tags.size > 0) this.markContentChanged([...tags]);
				if (this.#changes() === before) return;

				this.#rotate();
				for (const [read, scope] of this.#scopes) {
					if (snapshot(read, this.#storage.sql) !== scope.snapshot) {
						this.#scopes.delete(read);
					}
				}
			},
		};
	}
}
