import createConsoleTransport from "./console-transport/index.js";
import requestIdStorage from "./request-id-storage.js";
import type {
	LogEntry,
	LogEntryLevel,
	LogInput,
	LogLevel,
	LoggerOverride,
	LogTransport,
	LucidLogger,
} from "./types.js";

const LOG_LEVELS: Record<LogLevel, number> = {
	silent: -1,
	error: 0,
	warn: 1,
	info: 2,
	debug: 3,
} as const;

type LoggerState = {
	emittedKeys: Set<string>;
	destroyed: boolean;
	level: LogLevel;
	transport: LogTransport;
};

let isBuffering = false;
let logBuffer: Array<LogEntry | (() => void)> = [];

/**
 * Reports provider failures without allowing logging to interrupt application work.
 */
const reportTransportError = (
	operation: "write" | "flush" | "destroy",
	error: unknown,
) => {
	try {
		console.error(`Lucid logger transport failed to ${operation}`, error);
	} catch {
		// Logging must never break application work.
	}
};

/**
 * Checks an entry against the configured process-level log threshold.
 */
const shouldLog = (
	currentLevel: LogLevel,
	messageLevel: LogEntryLevel,
): boolean => {
	return LOG_LEVELS[messageLevel] <= LOG_LEVELS[currentLevel];
};

/** Reads the ID of the request being handled, when there is one. */
const getActiveRequestId = () => requestIdStorage.getStore();

/**
 * Writes an entry while containing synchronous and asynchronous transport failures.
 */
const safelyWrite = (state: LoggerState, entry: LogEntry) => {
	if (state.destroyed) return;

	if (entry.dedupeKey !== undefined) {
		const key = JSON.stringify([entry.owner, entry.dedupeKey]);
		if (state.emittedKeys.has(key)) return;
		state.emittedKeys.add(key);
	}

	try {
		const result = state.transport.write(entry) as unknown;
		if (
			typeof result === "object" &&
			result !== null &&
			"then" in result &&
			typeof result.then === "function"
		) {
			void Promise.resolve(result).catch((error) => {
				reportTransportError("write", error);
			});
		}
	} catch (error) {
		reportTransportError("write", error);
	}
};

/**
 * Runs an optional transport lifecycle hook without leaking provider failures.
 */
const safelyRunTransportLifecycle = async (
	state: LoggerState,
	operation: "flush" | "destroy",
) => {
	if (state.destroyed) return;

	const fn = state.transport[operation];
	if (!fn) return;

	try {
		await fn();
	} catch (error) {
		reportTransportError(operation, error);
	}
};

const createLoggerState = ({
	level = "info",
	transport = createConsoleTransport({ verbose: level === "debug" }),
}: LoggerOverride = {}): LoggerState => ({
	emittedKeys: new Set(),
	destroyed: false,
	level,
	transport,
});

let processLogger = createLoggerState();
const hosts: LoggerState[] = [];

/** During a restart the replacement can start before the previous host closes. */
const activeState = () => hosts.at(-1) ?? processLogger;

/**
 * Creates the structured entry before buffering or delivering it.
 */
const writeLog = (state: LoggerState, level: LogEntryLevel, log: LogInput) => {
	if (!isBuffering && !shouldLog(state.level, level)) return;

	const requestId = log.requestId ?? getActiveRequestId();
	const entry: LogEntry = {
		...log,
		...(requestId ? { requestId } : {}),
		level,
		owner: log.owner ?? "core",
		timestamp: new Date().toISOString(),
	};

	if (isBuffering) {
		logBuffer.push(entry);
		return;
	}

	safelyWrite(state, entry);
};

/**
 * Flushes pending work before releasing a transport and marks it closed.
 */
const closeLoggerTransport = async (state: LoggerState) => {
	if (state.destroyed) return;

	await safelyRunTransportLifecycle(state, "flush");
	await safelyRunTransportLifecycle(state, "destroy");
	state.destroyed = true;
};

/** Configures logging in processes that run without an application host, such as job workers. */
export const initializeLogger = async (props?: LoggerOverride) => {
	await destroyLogger();
	const state = createLoggerState(props);
	processLogger = state;
	return createLogger(() => state);
};

/** A host releases only its own transport, including when startup fails or hosts close out of order. */
export const registerHostLogger = (props: LoggerOverride) => {
	const state = createLoggerState(props);
	hosts.push(state);

	return async () => {
		const index = hosts.indexOf(state);
		if (index < 0) return;
		hosts.splice(index, 1);
		if (
			hosts.some((host) => host.transport === state.transport) ||
			processLogger.transport === state.transport
		) {
			return;
		}
		await closeLoggerTransport(state);
	};
};

/**
 * Buffers internal logs so they do not interrupt the CLI progress UI.
 */
export const startLoggerBuffering = () => {
	isBuffering = true;
};

/** Defers already-formatted tool output until CLI startup buffering ends. */
export const writeBufferedLog = (write: () => void) => {
	if (isBuffering) logBuffer.push(write);
	else write();
};

/**
 * Drains CLI-buffered entries through the current transport and flushes it.
 */
export const stopLoggerBuffering = async () => {
	isBuffering = false;
	const bufferedEntries = logBuffer;
	logBuffer = [];

	if (processLogger.destroyed) {
		processLogger = createLoggerState({ level: processLogger.level });
	}
	const loggerState = activeState();

	for (const entry of bufferedEntries) {
		if (typeof entry === "function") {
			entry();
			continue;
		}

		if (shouldLog(loggerState.level, entry.level)) {
			safelyWrite(loggerState, entry);
		}
	}

	await safelyRunTransportLifecycle(loggerState, "flush");
};

/**
 * Flushes and closes the process transport while preserving CLI reload buffers.
 */
export const destroyLogger = async () => {
	if (!hosts.some((host) => host.transport === processLogger.transport)) {
		await closeLoggerTransport(processLogger);
	}
};

/** Public imports follow the active host, while an explicitly initialized logger keeps its own state. */
const createLogger = (state: () => LoggerState): LucidLogger => ({
	get level() {
		return state().level;
	},
	error: (log) => writeLog(state(), "error", log),
	warn: (log) => writeLog(state(), "warn", log),
	info: (log) => writeLog(state(), "info", log),
	debug: (log) => writeLog(state(), "debug", log),
	flush: () => safelyRunTransportLifecycle(state(), "flush"),
});

export default createLogger(activeState);
