import { type ChildProcess, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import endProcessGroup from "./end-process-group.ts";
import { paths } from "./paths.ts";
import type { ReaperMessage } from "./reap-process-groups.ts";

export type CommandOptions = {
	command: string;
	args: string[];
	cwd: string;
	env?: Record<string, string>;
	/** A file that collects the command's output, or "inherit" to show it live. */
	output: string | "inherit";
};

export type RunningCommand = {
	/** Resolves with the exit code after process-group cleanup and log flushing. */
	exit: Promise<number>;
	/** Signals the process group and waits for `exit`. */
	stop(): Promise<void>;
};

const running = new Set<RunningCommand>();

let reaper: ChildProcess | undefined;

const tellReaper = (message: ReaperMessage) => {
	if (!reaper) {
		reaper = spawn(
			process.execPath,
			[path.join(paths.harness, "utils/reap-process-groups.ts")],
			{
				// oxlint-disable-next-line lucid/comments -- reaper must survive its parent's process group ending
				// Detach so the reaper survives termination of the parent process group.
				detached: true,
				stdio: ["ignore", "ignore", "ignore", "ipc"],
			},
		);
		reaper.unref();
		reaper.channel?.unref();
	}
	reaper.send(message, () => undefined);
};

/**
 * Starts a command in its own process group, with output to a log or the terminal.
 * Cleans up the group on command exit or cancellation. The reaper handles parent exit.
 */
export const startCommand = async (
	options: CommandOptions,
): Promise<RunningCommand> => {
	let log: ReturnType<typeof createWriteStream> | undefined;
	if (options.output !== "inherit") {
		await mkdir(path.dirname(options.output), { recursive: true });
		log = createWriteStream(options.output, { flags: "a" });
	}

	const child = spawn(options.command, options.args, {
		cwd: options.cwd,
		env: { ...process.env, ...options.env },
		stdio: ["ignore", log ? "pipe" : "inherit", log ? "pipe" : "inherit"],
		detached: true,
	});
	const group = child.pid;
	if (group) {
		tellReaper({ type: "add", group });
	}
	if (log) {
		child.stdout?.pipe(log, { end: false });
		child.stderr?.pipe(log, { end: false });
	}

	let ending: Promise<void> | undefined;
	const end = () => {
		ending ??= group ? endProcessGroup(group) : Promise.resolve();
		return ending;
	};
	// oxlint-disable-next-line lucid/comments -- other group members can keep output open past exit
	// Start cleanup on exit because other group members can keep the output open.
	child.once("exit", () => {
		void end();
	});

	const exit = new Promise<number>((resolve, reject) => {
		child.once("error", reject);
		child.once("close", (code) => {
			end().then(() => {
				if (group) {
					tellReaper({ type: "remove", group });
				}
				if (log) {
					log.end(() => resolve(code ?? 1));
				} else {
					resolve(code ?? 1);
				}
			}, reject);
		});
	});

	const command: RunningCommand = {
		exit,
		stop: async () => {
			await end();
			await exit.catch(() => undefined);
		},
	};
	running.add(command);
	void exit.finally(() => running.delete(command)).catch(() => undefined);
	return command;
};

/** Runs a command to the end and returns its exit code. */
export const runCommand = async (options: CommandOptions): Promise<number> =>
	(await startCommand(options)).exit;

/** Stops every command still running, such as when the run is canceled. */
export const stopAllCommands = async (): Promise<void> => {
	await Promise.all([...running].map((command) => command.stop()));
};
