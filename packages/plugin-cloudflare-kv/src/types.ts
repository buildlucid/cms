/// <reference types="@cloudflare/workers-types" />
import type { KvAdapterOptions } from "@lucidcms/core/types";

export type PluginOptions = KvAdapterOptions & {
	/**
	 * Cloudflare KV binding name. Defaults to "LUCID_KV".
	 */
	binding?: string;
	/**
	 * The KV namespace's ID, for the binding the Cloudflare runtime generates.
	 */
	namespaceId?: string;
};

/**
 * The KV calls the adapter makes, with text values. A KV namespace binding answers them, and so does `LucidKvService`
 * through the service binding `--remote` uses for a namespace without an ID.
 */
export type KvBinding = {
	get(key: string, options: { type: "text" }): Promise<string | null>;
	put(
		key: string,
		value: string,
		options?: { expirationTtl?: number },
	): Promise<void>;
	delete(key: string): Promise<void>;
	/** Over RPC, such as through the service binding, the result is disposable. */
	list(options: {
		prefix?: string;
		cursor?: string;
	}): Promise<
		{ keys: { name: string }[] } & (
			| { list_complete: false; cursor: string }
			| { list_complete: true }
		) &
			Partial<Disposable>
	>;
};
