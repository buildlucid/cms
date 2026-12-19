import path from "node:path";
import { defineConfig } from "vitest/config";
import loadContext from "../../environment/load-context.ts";
import { paths } from "../../utils/paths.ts";
import HarnessReporter from "./reporter.ts";

const context = loadContext();

/** How long a simulation may take for each sequence it tries. */
const SIMULATION_SEQUENCE_MS = 60_000;

/** The config every Vitest lane runs with. The context decides which suite folder it reads. */
export default defineConfig({
	test: {
		name: `${context.setup.name} ${context.lane} (${context.mode})`,
		root: paths.root,
		include: [`suites/${context.lane}/**/*.test.ts`],
		reporters: ["default", new HarnessReporter()],
		testTimeout:
			context.lane === "simulation"
				? context.simulationRuns * SIMULATION_SEQUENCE_MS
				: 30_000,
		hookTimeout: 60_000,
		passWithNoTests: true,
		// oxlint-disable-next-line lucid/comments -- a shared cache is wiped while other lanes write
		// Lanes run side by side and Vitest wipes a shared cache on lockfile change, so each lane keeps its own.
		fsModuleCachePath: path.join(
			paths.output,
			"cache",
			`${context.setup.name}-${context.lane}-${context.mode}`,
		),
		maxWorkers: context.workers,
		server: {
			deps: {
				// oxlint-disable-next-line lucid/comments -- Vitest and Node must load the same core
				// Packages are linked from this repo, so Vitest would transform its own copy; Node must share one core instance.
				external: [/\/packages\/[^/]+\/dist\//],
			},
		},
	},
});
