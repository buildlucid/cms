import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "tsdown";

const require = createRequire(import.meta.url);

export default defineConfig({
	entry: ["src/index.ts", "src/browser.ts", "src/server.ts"],
	dts: true,
	format: "esm",
	shims: false,
	sourcemap: true,
	clean: true,
	metafile: true,
	deps: {
		alwaysBundle: ["linkedom"],
		onlyBundle: false,
	},
	alias: {
		canvas: path.join(
			path.dirname(require.resolve("linkedom/package.json")),
			"commonjs/canvas-shim.cjs",
		),
		"cssomnom/parse": fileURLToPath(
			new URL("./src/utils/no-stylesheets.ts", import.meta.url),
		),
	},
});
