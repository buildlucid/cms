import type { TestStatus } from "../report/types.ts";

/**
 * Lane progress events stored as JSON lines. Tests use lane-relative file paths and full names
 * joined by ` > `; benchmarks use their IDs as test names.
 */
export type ProgressEventBody =
	| { type: "files"; total: number }
	| { type: "collected"; file: string; tests: number }
	| { type: "test-start"; file: string; name: string }
	| {
			type: "test-progress";
			file: string;
			name: string;
			done: number;
			total: number;
	  }
	| {
			type: "test-end";
			file: string;
			name: string;
			status: TestStatus;
			durationMs: number;
			/** The first error with its causes, for a failed test. The live output shortens it. */
			error?: string;
	  };

export type ProgressEvent = ProgressEventBody & {
	/** When it happened, in milliseconds since the epoch. */
	at: number;
};
