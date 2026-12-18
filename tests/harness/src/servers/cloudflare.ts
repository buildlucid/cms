import path from "node:path";
import { paths } from "../utils/paths.ts";
import { startCommand } from "../utils/run-command.ts";
import type { ServerLauncher } from "./types.ts";

/**
 * Runs the built Worker in workerd through `lucidcms preview`, which also builds it.
 * The setup's config reads its port from `HARNESS_PORT`. Lucid's job scheduler ticks from its
 * Durable Object's alarms, which local workerd fires as Cloudflare does. Its local queue sends
 * one batch at a time, so a job that runs for long holds up every other test's jobs.
 */
const OUTPUT = ".cloudflare/output/v1/workers/default";

const cloudflareLauncher: ServerLauncher = {
	output: { root: OUTPUT, assets: `${OUTPUT}/assets` },
	build: async () => {},
	start: (options) =>
		startCommand({
			command: path.join(paths.bin, "lucidcms"),
			args: ["preview"],
			cwd: options.setup.directory,
			env: {
				...options.env,
				HARNESS_PORT: String(options.port),
				CI: "true",
			},
			output: options.log,
		}),
};

export default cloudflareLauncher;
