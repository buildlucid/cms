import { watchLucidProject } from "@lucidcms/core/vite";
import type { Plugin } from "vite";

type WatchOptions = Pick<
	Parameters<typeof watchLucidProject>[1],
	"project" | "ready"
>;

/** Lets Astro reload its integration when Lucid needs a new project. */
const createResourceWatchPlugin = ({
	project,
	ready,
}: WatchOptions): Plugin => ({
	name: "lucid:resource-watch",
	apply: "serve",
	configureServer(server) {
		watchLucidProject(server, {
			project,
			ready,
			onChange(file) {
				if (file !== project.configPath) {
					server.watcher.emit("change", project.configPath);
				}
			},
		});
	},
});

export default createResourceWatchPlugin;
