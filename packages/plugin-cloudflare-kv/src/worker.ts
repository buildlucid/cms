import { WorkerEntrypoint } from "cloudflare:workers";
import type { KvBinding } from "./types.js";
import isKvBinding from "./utils/is-kv-binding.js";

/** Set by the service binding: the name of the Worker's KV binding to reach. */
type ServiceProps = { binding: string };

/**
 * Private entrypoint through which `--remote` commands reach the deployed Worker's KV namespace when it has no ID to
 * bind directly. It answers only the calls the adapter makes, on whichever KV namespace binding the caller names in
 * its props, and refuses other bindings, such as an R2 bucket.
 */
export class LucidKvService
	extends WorkerEntrypoint<Record<string, unknown>, ServiceProps>
	implements KvBinding
{
	get(key: string, options: { type: "text" }) {
		return this.#namespace().get(key, options);
	}

	put(key: string, value: string, options?: { expirationTtl?: number }) {
		return this.#namespace().put(key, value, options);
	}

	delete(key: string) {
		return this.#namespace().delete(key);
	}

	list(options: { prefix?: string; cursor?: string }) {
		return this.#namespace().list(options);
	}

	#namespace() {
		const { binding } = this.ctx.props;
		const namespace = this.env[binding];
		if (!isKvBinding(namespace)) {
			throw new Error(`This Worker has no KV namespace bound as "${binding}".`);
		}
		return namespace;
	}
}
