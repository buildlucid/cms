import path from "node:path";
import type { ViteDevServer } from "vite";
import { serverReadiness } from "./lucid-dev-plugin.js";
import type { LucidViteProject } from "./types.js";

/** Reloads the page for edits to public assets. Other project changes need a fresh config, including changes to the list of public files plugins receive. */
const watchProject = (
	server: ViteDevServer,
	props: {
		project: Pick<
			LucidViteProject,
			"configPath" | "configDependencies" | "resources"
		>;
		ready: Promise<boolean>;
		/** Additional paths that always restart the server. */
		inputs?: string[];
		onChange: (file: string) => void;
	},
) => {
	const { resources, configPath, configDependencies } = props.project;
	const inputs = [configPath, ...configDependencies, ...(props.inputs ?? [])];
	const publicFiles = new Set(resources.files.public.map((file) => file.path));
	for (const [kind, files] of Object.entries(resources.files)) {
		if (kind === "public") continue;
		for (const file of files) publicFiles.delete(file.path);
	}

	// A save should still retry migrations after a failed startup.
	let ready = false;
	void (serverReadiness.get(server) ?? props.ready).then((result) => {
		ready = result;
	});

	const onFile = (event: string, file: string) => {
		if (event !== "add" && event !== "change" && event !== "unlink") return;

		const absolute = path.resolve(file);
		const matches = (input: string) =>
			absolute === input || absolute.startsWith(`${input}${path.sep}`);
		if (inputs.some(matches)) return props.onChange(absolute);
		if (event === "change" && ready && publicFiles.has(absolute)) {
			server.environments.client.hot.send({ type: "full-reload" });
			return;
		}
		if (resources.watch.some(matches)) props.onChange(absolute);
	};

	const { watcher } = server;
	watcher.add([...inputs, ...resources.watch]);
	watcher.on("all", onFile);
};

export default watchProject;
