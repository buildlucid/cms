import { expect, test, vi } from "vitest";
import getStorageUsage from "./get-storage-usage.js";

const mediaUsage = vi.fn(async () => ({ usedBytes: 30, limitBytes: 100 }));
const read = (env: Record<string, unknown>, isTransaction = false) =>
	getStorageUsage({ env, db: { isTransaction } } as never);

test("the limit comes from Lucid Hosting, and never during a transaction", async () => {
	expect(await read({})).toBeNull();
	expect(await read({ LUCID_PLATFORM: { mediaUsage } })).toEqual({
		usedBytes: 30,
		limitBytes: 100,
	});

	mediaUsage.mockClear();
	await expect(read({ LUCID_PLATFORM: { mediaUsage } }, true)).rejects.toThrow(
		"outside a transaction",
	);
	expect(mediaUsage).not.toHaveBeenCalled();
});
