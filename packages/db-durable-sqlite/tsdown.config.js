import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["src/index.ts", "src/types.ts", "src/worker.ts", "src/platform.ts"],
	dts: true,
	format: "esm",
	shims: false,
	sourcemap: true,
	clean: true,
	metafile: true,
	deps: { neverBundle: ["cloudflare:workers"] },
});
