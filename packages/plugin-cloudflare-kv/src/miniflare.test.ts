import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { rolldown } from "rolldown";
import { afterAll, beforeAll, expect, test } from "vitest";

let miniflare: Miniflare;

beforeAll(async () => {
	const bundle = await rolldown({
		input: fileURLToPath(new URL("./tests/worker.ts", import.meta.url)),
		platform: "node",
		external: [/^cloudflare:/],
		resolve: { extensionAlias: { ".js": [".ts", ".js"] } },
	});
	const {
		output: [entry],
	} = await bundle.generate({ format: "esm", codeSplitting: false });
	await bundle.close();
	miniflare = new Miniflare({
		workers: [
			{
				config: {
					name: "cms",
					compatibilityDate: "2026-12-08",
					compatibilityFlags: ["nodejs_compat"],
					env: {
						//* not LUCID_KV, so the entrypoint must take the name from its props
						CACHE: { type: "kv" },
						SERVICE: {
							type: "worker",
							worker: "cms",
							exportName: "LucidKvService",
							props: { binding: "CACHE" },
						},
						BUCKET: { type: "r2" },
						BUCKET_SERVICE: {
							type: "worker",
							worker: "cms",
							exportName: "LucidKvService",
							props: { binding: "BUCKET" },
						},
					},
					exports: { LucidKvService: { type: "worker" } },
					manifest: {
						mainModule: "index.mjs",
						modules: { "index.mjs": { type: "esm", contents: entry.code } },
					},
				},
			},
		],
	});
});

afterAll(async () => miniflare?.dispose());

test("a service binding to LucidKvService answers the adapter's calls with the KV namespace its props name, and nothing else", async () => {
	const response = await miniflare.dispatchFetch("http://localhost/");
	if (!response.ok) throw new Error(await response.text());
	expect(await response.json()).toEqual({
		value: "1",
		deleted: null,
		keys: ["lucid:b"],
		complete: true,
		stored: "2",
		remaining: ["other:c"],
		bucket: 'This Worker has no KV namespace bound as "BUCKET".',
	});
});
