import { build } from "vite";
import { adminDocumentFileName } from "./vite/admin-document-plugin.js";
import createAdminVite, {
	type AdminViteOptions,
} from "./vite/create-admin-vite.js";

/** Builds the admin once for a host's server document and client assets. */
export const buildAdmin = async (
	options: AdminViteOptions & {
		projectRoot: string;
		/** Write files here when the host doesn't emit them through its own client build. */
		outDir?: string;
		/** The folder Lucid serves built assets from, which runtimes cache. */
		assetsDir: string;
	},
) => {
	const result = await build({
		root: options.projectRoot,
		configFile: false,
		mode: "production",
		logLevel: "warn",
		publicDir: false,
		plugins: createAdminVite(options).plugins,
		build: {
			write: options.outDir !== undefined,
			outDir: options.outDir,
			emptyOutDir: true,
			assetsDir: options.assetsDir,
			chunkSizeWarningLimit: Infinity,
			// The admin compiles with each build, which Rolldown's timing warnings would report though nobody can act on it.
			rolldownOptions: { checks: { bundlerTimings: false } },
		},
	});

	if (!("output" in result)) {
		throw new Error("Expected a single admin build.");
	}

	// Keep just the files for the host's client build, releasing Vite's module graph.
	const files = result.output.map((file) => ({
		fileName: file.fileName,
		source: file.type === "chunk" ? file.code : file.source,
	}));
	const html = files.find(
		(file) => file.fileName === adminDocumentFileName,
	)?.source;
	if (typeof html !== "string") {
		throw new Error("The admin's document is missing from the client build.");
	}

	return { html, files };
};
