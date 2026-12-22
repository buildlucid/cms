import { execFileSync } from "node:child_process";
import { ROOT } from "../constants.ts";

/** Runs a command from the repository root and returns its output. Throws when it fails. */
const run = (command: string, args: string[]): string =>
	execFileSync(command, args, {
		cwd: ROOT,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();

export default run;
