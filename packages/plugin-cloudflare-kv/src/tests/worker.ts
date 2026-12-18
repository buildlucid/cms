import type { ServiceContext } from "@lucidcms/core/types";
import cloudflareKvAdapter from "../adapter.js";
import isKvBinding from "../utils/is-kv-binding.js";

export { LucidKvService } from "../worker.js";

/** Makes the adapter's calls through the service binding `--remote` uses, reads the namespace directly to check them, and tries a service binding whose props name an R2 bucket. */
export default {
	async fetch(_request: Request, env: Record<string, unknown>) {
		const { SERVICE, CACHE, BUCKET_SERVICE } = env;
		if (
			!isKvBinding(SERVICE) ||
			!isKvBinding(CACHE) ||
			!isKvBinding(BUCKET_SERVICE)
		) {
			return new Response("Expected the KV and service bindings.", {
				status: 500,
			});
		}

		await SERVICE.put("lucid:a", "1");
		await SERVICE.put("lucid:b", "2", { expirationTtl: 60 });
		const value = await SERVICE.get("lucid:a", { type: "text" });
		await SERVICE.delete("lucid:a");
		const listed = await SERVICE.list({ prefix: "lucid:" });
		const stored = await CACHE.get("lucid:b", { type: "text" });

		//* the adapter lists through the service, so each page is an RPC result it disposes
		await CACHE.put("other:c", "3");
		const context = { env: { LUCID_KV: SERVICE } } as unknown as ServiceContext;
		await cloudflareKvAdapter({}).clear(context);

		return Response.json({
			value,
			deleted: await SERVICE.get("lucid:a", { type: "text" }),
			keys: listed.keys.map((key) => key.name),
			complete: listed.list_complete,
			stored,
			remaining: (await CACHE.list({})).keys.map((key) => key.name),
			//* props that name an R2 bucket reach nothing
			bucket: await BUCKET_SERVICE.get("lucid:a", { type: "text" }).then(
				() => "reached",
				(error: unknown) => (error instanceof Error ? error.message : ""),
			),
		});
	},
};
