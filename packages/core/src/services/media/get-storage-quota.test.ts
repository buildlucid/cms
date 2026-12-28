import { expect, test, vi } from "vitest";
import type { MediaStorageUsage } from "../../libs/media-storage/types.js";

vi.mock("./get-storage-usage.js", () => ({
	default: async () => ({
		error: undefined,
		data: { media: 30, processedImages: 10, total: 40 },
	}),
}));

import getStorageQuota from "./get-storage-quota.js";

const quota = async (
	storageBytes: number | false,
	reported?: MediaStorageUsage | null,
) => {
	const result = await getStorageQuota({
		config: { media: { limits: { storageBytes } } },
		mediaStorage: [
			{ getStorageUsage: async () => ({ error: undefined, data: reported }) },
			{},
		],
	} as never);
	return result.data;
};

test("the limit with the least room left counts, along with its own usage", async () => {
	const plan = { usedBytes: 30, limitBytes: 100 };

	expect(await quota(false)).toEqual({ used: 40, limit: null });
	expect(await quota(false, null)).toEqual({ used: 40, limit: null });
	expect(await quota(50, null)).toEqual({ used: 40, limit: 50 });
	expect(await quota(false, plan)).toEqual({ used: 30, limit: 100 });
	expect(await quota(500, plan)).toEqual({ used: 30, limit: 100 });
	expect(await quota(50, plan)).toEqual({ used: 40, limit: 50 });
});
