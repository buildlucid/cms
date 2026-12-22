import { execFileSync } from "node:child_process";
import { ROOT } from "../constants.ts";

/** Runs a command that shows its output and can ask questions, such as npm's 2FA prompt. */
const runAttached = (command: string, args: string[]) => {
	execFileSync(command, args, { cwd: ROOT, stdio: "inherit" });
};

export default runAttached;
