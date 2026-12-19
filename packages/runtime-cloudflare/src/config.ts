import type { WorkerConfig } from "@cloudflare/config";

/**
 * Wraps the host's Worker, or a custom `entrypoint`, with Lucid's handlers, Durable Objects and services,
 * keeping your existing `cloudflare.config.ts` settings and bindings.
 *
 * @example
 * ```ts
 * // cloudflare.config.ts
 * import { bindings, defineConfig } from "cf/config";
 * import { withLucid } from "@lucidcms/cloudflare/config";
 *
 * export default defineConfig({
 *   worker: withLucid({
 *     name: "my-site",
 *     compatibilityDate: "2026-12-08",
 *     env: {
 *       LUCID_DB: bindings.hyperdrive({ id: "HYPERDRIVE_ID" }),
 *     },
 *   }),
 * });
 * ```
 */
export const withLucid =
	(worker: WorkerConfig, options?: { configPath?: string }) =>
	async (): Promise<WorkerConfig> => {
		// oxlint-disable-next-line lucid/comments -- a static import breaks Cloudflare config loading
		// Cloudflare's config loader denies Vite access to files imported as it loads, so load Lucid modules lazily.
		const { default: resolveLucidWorker } =
			await import("./services/resolve-lucid-worker.js");
		return resolveLucidWorker(worker, options);
	};
