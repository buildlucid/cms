import { expect, test, vi } from "vitest";
import cliLogger from "./logger.js";
import { type CliOutputStream, captureCliOutput } from "./output.js";

/** Collects what a capture receives. */
const createSink = () => {
	const lines: Array<[CliOutputStream, string]> = [];
	return {
		lines,
		sink: (stream: CliOutputStream, message: string) => {
			lines.push([stream, message]);
		},
	};
};

test("concurrent captures each receive only their own output, on its stream", async () => {
	const first = createSink();
	const second = createSink();
	const { promise: paused, resolve: resume } = Promise.withResolvers<void>();

	await Promise.all([
		captureCliOutput(first.sink, async () => {
			cliLogger.log("first before");
			await paused;
			cliLogger.error("first after");
		}),
		captureCliOutput(second.sink, async () => {
			cliLogger.log("second");
			resume();
		}),
	]);

	expect(first.lines).toEqual([
		["stdout", "first before"],
		["stderr", expect.stringContaining("first after")],
	]);
	expect(second.lines).toEqual([["stdout", "second"]]);
});

test("prints to the console outside a capture", () => {
	const log = vi.spyOn(console, "log").mockImplementation(() => {});

	cliLogger.log("plain");

	expect(log).toHaveBeenCalledWith("plain");
	log.mockRestore();
});
