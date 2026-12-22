import run from "./run.ts";

/** Runs a command like `run`, but returns undefined when it fails. */
const tryRun = (command: string, args: string[]): string | undefined => {
	try {
		return run(command, args);
	} catch {
		return undefined;
	}
};

export default tryRun;
