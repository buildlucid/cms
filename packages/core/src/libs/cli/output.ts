import { AsyncLocalStorage } from "node:async_hooks";

/** The terminal stream a line of CLI output belongs on. */
export type CliOutputStream = "stdout" | "stderr";

/** Receives the lines `cliLogger` prints while it captures them. */
export type CliOutputSink = (stream: CliOutputStream, message: string) => void;

const sinks = new AsyncLocalStorage<CliOutputSink>();

/** Prints a line of `cliLogger` output to the sink capturing it, or to the console. */
export const printCliOutput = (stream: CliOutputStream, message: string) => {
	const sink = sinks.getStore();
	if (sink) sink(stream, message);
	else if (stream === "stderr") console.error(message);
	else console.log(message);
};

/**
 * Runs `run` with the lines `cliLogger` prints sent to `sink` rather than the console, such as a
 * task in a deployment sending them back to the command that started it. Each call captures only
 * its own async work, so concurrent captures don't mix.
 */
export const captureCliOutput = <Result>(
	sink: CliOutputSink,
	run: () => Result,
): Result => sinks.run(sink, run);
