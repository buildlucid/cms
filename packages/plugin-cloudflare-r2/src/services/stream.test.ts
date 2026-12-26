/// <reference types="@cloudflare/workers-types" />

import { describe, expect, test, vi } from "vitest";
import stream from "./stream.js";

const r2 = (methods: Record<string, unknown>) =>
	({
		head: vi.fn(),
		get: vi.fn(),
		put: vi.fn(),
		delete: vi.fn(),
		list: vi.fn(),
		...methods,
	}) as unknown as R2Bucket;

describe("stream", () => {
	test("returns not modified when the binding condition fails", async () => {
		const get = vi.fn(async (_key: string, _options?: { onlyIf: Headers }) => ({
			etag: "etag",
			httpMetadata: {
				contentType: "image/png",
			},
		}));

		const binding = r2({ get });
		const service = stream({ binding: "R2" });

		const response = await service(
			{
				env: {
					R2: binding,
				},
			} as never,
			{
				key: "public/uuid",
				ifNoneMatch: '"etag"',
			},
		);

		expect(response.notModified).toBe(true);
		expect(response.etag).toBe("etag");
		expect(response.body).toEqual(new Uint8Array());

		const options = get.mock.calls[0]?.[1];
		if (!options) {
			throw new Error("Expected conditional options to be passed to R2");
		}

		expect(options.onlyIf.get("If-None-Match")).toBe('"etag"');
	});

	test.each([
		[
			{ start: 2, end: 4 },
			{ start: 2, end: 4 },
		],
		[
			{ start: 0, end: 8191 },
			{ start: 0, end: 9 },
		],
		[{ start: 6 }, { start: 6, end: 9 }],
	])("reads the range %j in one request", async (range, sent) => {
		const get = vi.fn(async () => ({ etag: "etag", size: 10, body: null }));
		const head = vi.fn();
		const service = stream({ binding: "R2" });

		const response = await service(
			{ env: { R2: r2({ get, head }) } } as never,
			{ key: "public/uuid", range },
		);

		expect(response).toMatchObject({
			contentLength: sent.end - sent.start + 1,
			totalSize: 10,
			range: sent,
		});
		expect(get).toHaveBeenCalledOnce();
		expect(head).not.toHaveBeenCalled();
	});

	test("refuses a range past the end of the file", async () => {
		const get = vi.fn().mockRejectedValue(new Error("not satisfiable"));
		const head = vi.fn(async () => ({ size: 10 }));
		const service = stream({ binding: "R2" });

		await expect(
			service({ env: { R2: r2({ get, head }) } } as never, {
				key: "public/uuid",
				range: { start: 10 },
			}),
		).rejects.toMatchObject({ error: { status: 416 } });
	});
});
