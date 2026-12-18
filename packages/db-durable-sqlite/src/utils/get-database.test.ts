import { initializeLogger } from "@lucidcms/core/runtime";
import type { LogEntry } from "@lucidcms/core/types";
import { expect, test, vi } from "vitest";
import getDatabase from "./get-database.js";

const placement = { locationHint: "weur", jurisdiction: "eu" } as const;

/** Sends Lucid's logs to a list the test reads, starting a fresh logger. */
const captureLogs = async () => {
	const entries: LogEntry[] = [];
	await initializeLogger({
		transport: { write: (entry) => void entries.push(entry) },
	});
	return entries;
};

/** A namespace whose `jurisdiction` throws, as local workerd's does. */
const failingNamespace = (error: Error) => ({
	getByName: vi.fn(() => ({})),
	jurisdiction: vi.fn(() => {
		throw error;
	}),
});

test("a namespace narrows to the jurisdiction and passes the location hint", async () => {
	const database = {};
	const scoped = { getByName: vi.fn(() => database) };
	const namespace = { getByName: vi.fn(), jurisdiction: vi.fn(() => scoped) };

	await expect(
		getDatabase({ LUCID_DB: namespace }, "LUCID_DB", "lucid", placement),
	).resolves.toBe(database);
	expect(namespace.jurisdiction).toHaveBeenCalledWith("eu");
	expect(scoped.getByName).toHaveBeenCalledWith("lucid", {
		locationHint: "weur",
	});
});

test("a service binding receives the placement to apply in its own Worker", async () => {
	const service = { fetch: vi.fn(), getByName: vi.fn(async () => ({})) };

	await getDatabase({ LUCID_DB: service }, "LUCID_DB", "lucid", placement);
	expect(service.getByName).toHaveBeenCalledWith("lucid", placement);
});

test("local workerd's missing jurisdictions fall back to the plain namespace and warn once", async () => {
	const entries = await captureLogs();
	const namespace = failingNamespace(
		new Error("Jurisdiction restrictions are not implemented in workerd."),
	);

	const connect = () =>
		getDatabase({ LUCID_DB: namespace }, "LUCID_DB", "lucid", placement);
	await connect();
	await connect();
	expect(namespace.getByName).toHaveBeenCalledTimes(2);
	expect(namespace.getByName).toHaveBeenCalledWith("lucid", {
		locationHint: "weur",
	});
	expect(entries).toEqual([
		expect.objectContaining({
			level: "warn",
			owner: "durable-sqlite",
			data: { jurisdiction: "eu" },
		}),
	]);
});

test("any other jurisdiction error is rethrown without a warning", async () => {
	const entries = await captureLogs();
	const failure = new Error("Invalid jurisdiction");
	const namespace = failingNamespace(failure);

	await expect(
		getDatabase({ LUCID_DB: namespace }, "LUCID_DB", "lucid", placement),
	).rejects.toBe(failure);
	expect(namespace.getByName).not.toHaveBeenCalled();
	expect(entries).toEqual([]);
});
