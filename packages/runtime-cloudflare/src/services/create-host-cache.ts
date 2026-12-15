import type { LucidHost } from "@lucidcms/core/types";

type HostCreation = {
	startedAt: number;
	error?: unknown;
};

/** Only the initializing event can await its own I/O. Other events wait for the completed host. */
const createHostCache = () => {
	let host: LucidHost | undefined;
	let pending: HostCreation | undefined;
	let destroyed = false;

	const get = async (
		create: () => Promise<LucidHost>,
		anchor?: (promise: Promise<unknown>) => void,
	): Promise<LucidHost> => {
		if (destroyed) throw new Error("The Lucid host was destroyed.");
		if (host) return host;

		const creation = pending;
		if (!creation) {
			const current: HostCreation = { startedAt: Date.now() };
			pending = current;
			const task = create()
				.then(async (created) => {
					if (destroyed) {
						await created.destroy();
						throw new Error("The Lucid host was destroyed while it started.");
					}

					// A retry after a timed-out event may have finished first.
					const initialized = host;
					if (initialized) {
						await created.destroy();
						return initialized;
					}
					host = created;
					pending = undefined;
					return host;
				})
				.catch((error) => {
					current.error = error;
					if (pending === current) pending = undefined;
					throw error;
				});

			try {
				anchor?.(task);
			} catch {
				// The creating request still owns and awaits initialization.
			}
			return task;
		}

		const deadline = creation.startedAt + 30_000;
		let pollDelay = 1;
		while (!destroyed && pending === creation && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, pollDelay));
			pollDelay = Math.min(pollDelay * 2, 25);
		}

		if ("error" in creation) throw creation.error;
		if (pending === creation) pending = undefined;
		return get(create, anchor);
	};

	return {
		get,
		/** Also disposes of a host that finishes starting after shutdown. */
		destroy: async () => {
			destroyed = true;
			const current = host;
			host = undefined;
			await current?.destroy();
		},
	};
};

export default createHostCache;
