/** Request context required to resolve an invocation-safe Lucid toolkit. */
export type LucidAstroContext = {
	request: Request;
	locals: object;
};

/** Options accepted by the Lucid Astro integration. */
export type LucidAstroOptions = {
	/** Path to `lucid.config.*`. Defaults to the config found from the current directory. */
	configPath?: string;
	/** Controls how Astro page caching integrates with Lucid. */
	cache?: {
		/** Purge public, server-rendered pages when their Lucid content changes. Requires Workers Cache and Astro's cacheCloudflare() provider. Defaults to false. */
		autoInvalidate?: boolean;
	};
};
