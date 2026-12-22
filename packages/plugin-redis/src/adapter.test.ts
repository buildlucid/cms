import type { ServiceContext } from "@lucidcms/core/types";
import { expect, test, vi } from "vitest";
import redisKvAdapter from "./adapter.js";

const mocks = vi.hoisted(() => ({ exec: vi.fn() }));

vi.mock("ioredis", () => ({
	Redis: class {
		pipeline = () => ({ set: vi.fn(), exec: mocks.exec });
	},
}));

test("setMany fails when Redis refuses one of the values", async () => {
	const error = new Error("OOM command not allowed");
	const context = {} as ServiceContext;
	const items = [
		{ key: "a", value: "1" },
		{ key: "b", value: "2" },
	];
	const adapter = redisKvAdapter({ connection: "redis://localhost" });
	await adapter.lifecycle?.init?.({} as never);

	mocks.exec.mockResolvedValueOnce([
		[null, "OK"],
		[error, undefined],
	]);
	await expect(adapter.setMany(context, { items })).rejects.toThrow(error);

	mocks.exec.mockResolvedValueOnce([
		[null, "OK"],
		[null, "OK"],
	]);
	await expect(adapter.setMany(context, { items })).resolves.toBeUndefined();
});
