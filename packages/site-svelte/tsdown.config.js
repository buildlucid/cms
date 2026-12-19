import { defineConfig } from "tsdown";

export default defineConfig([
	{
		entry: ["src/index.ts"],
		dts: true,
		format: "esm",
		shims: false,
		sourcemap: true,
		clean: true,
		deps: {
			onlyBundle: false,
		},
	},
	...["server", "client", "vite"].map((entry) => ({
		entry: { [entry]: `src/${entry}.ts` },
		dts: false,
		format: "esm",
		shims: false,
		clean: false,
		outputOptions: { codeSplitting: false },
	})),
]);
