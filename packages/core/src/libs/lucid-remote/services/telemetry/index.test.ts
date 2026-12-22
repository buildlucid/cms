import { NOTFOUND, TIMEOUT } from "node:dns/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TelemetryEnvelope } from "../../../telemetry/types.js";
import sendTelemetryEvent from "./index.js";

const { resolve4 } = vi.hoisted(() => ({ resolve4: vi.fn() }));
vi.mock("node:dns/promises", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:dns/promises")>()),
	Resolver: class {
		resolve4 = resolve4;
	},
}));

const fetchMock = vi.fn<typeof fetch>();
const event = {} as TelemetryEnvelope;

beforeEach(() => {
	fetchMock.mockResolvedValue(new Response(null, { status: 202 }));
	vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

test("nothing is sent when DNS doesn't answer", async () => {
	resolve4.mockRejectedValue(Object.assign(new Error(), { code: TIMEOUT }));

	await expect(sendTelemetryEvent(undefined, event)).resolves.toBe(false);
	expect(fetchMock).not.toHaveBeenCalled();
});

test("events are sent once DNS answers, even for a name it doesn't know, such as localhost", async () => {
	resolve4.mockResolvedValueOnce(["192.0.2.1"]);
	await expect(sendTelemetryEvent(undefined, event)).resolves.toBe(true);

	resolve4.mockRejectedValue(Object.assign(new Error(), { code: NOTFOUND }));
	await expect(sendTelemetryEvent(undefined, event)).resolves.toBe(true);
	expect(fetchMock).toHaveBeenCalledTimes(2);
});
