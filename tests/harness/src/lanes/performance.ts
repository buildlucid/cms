import path from "node:path";
import { paths } from "../utils/paths.ts";
import type { Lane } from "./types.ts";

const performanceLane: Lane = {
	key: "performance",
	description:
		"Measurements of the project itself, such as how long a build or a migration takes.",
	modes: ["project"],
	exclusive: true,
	database: true,
	command: ({ filters, passthrough }) => ({
		command: process.execPath,
		args: [
			path.join(paths.harness, "lanes/performance/run.ts"),
			...filters.files.flatMap((file) => ["--file", file]),
			...filters.tests.flatMap((test) => ["--test", test]),
			...passthrough,
		],
	}),
};

export default performanceLane;
