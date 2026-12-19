import { defineConfig } from "tsdown";
import packageJson from "./package.json" with { type: "json" };

export default defineConfig({
	entry: {
		"exports/index": "src/exports/index.ts",
		"exports/types": "src/exports/types.ts",
		"exports/build": "src/exports/build.ts",
		"exports/extension": "src/exports/extension.ts",
		"exports/runtime": "src/exports/runtime.ts",
		"exports/toolkit": "src/exports/toolkit.ts",
		"exports/vite": "src/exports/vite.ts",
		"libs/cli/index": "src/libs/cli/index.ts",
	},
	deps: {
		neverBundle: [...Object.keys(packageJson.dependencies)],
		onlyBundle: false,
	},
	dts: true,
	format: "esm",
	shims: false,
	sourcemap: true,
	clean: true,
	metafile: true,
	minify: {
		codegen: {
			legalComments: "inline",
		},
	},
	platform: "node",
	hash: false,
	outputOptions: { chunkFileNames: "chunks/[name].mjs" },
	checks: { ineffectiveDynamicImport: false },
});
