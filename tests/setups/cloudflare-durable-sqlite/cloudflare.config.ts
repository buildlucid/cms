import { bindings, defineConfig } from "cf/config";

const worker = "lucid-harness-cloudflare-durable-sqlite";
const servedCommand = process.env.HARNESS_MODE === "served";

// oxlint-disable-next-line lucid/comments -- second workerd on the SQLite file bypasses transaction gate
// Commands beside a running server must go through its Durable Object. A second
// workerd opening the same SQLite file would bypass the object's transaction gate.
export default defineConfig({
	worker: {
		name: servedCommand ? `${worker}-cli` : worker,
		compatibilityDate: "2026-12-08",
		env: {
			LUCID_MEDIA_BUCKET: bindings.r2({ name: "lucid-harness-durable-media" }),
			...(servedCommand && {
				LUCID_DB: bindings.durableObject({ worker, exportName: "LucidSqlite" }),
			}),
		},
	},
});
