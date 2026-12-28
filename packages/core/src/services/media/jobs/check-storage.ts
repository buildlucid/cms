import z from "zod";
import constants from "../../../constants/constants.js";
import defineJob from "../../../libs/jobs/define-job.js";
import type { JobService } from "../../../libs/jobs/types.js";
import { LucidError } from "../../../utils/errors/index.js";
import resolve from "../../notifications/resolve.js";
import upsert from "../../notifications/upsert.js";
import getStorageQuota from "../get-storage-quota.js";
import { mediaNotificationKeys } from "../notifications/keys.js";
import { storageThresholdReachedNotification } from "../notifications/storage-threshold-reached.js";

const checkStorage: JobService = async ({ context }) => {
	const quotaRes = await getStorageQuota(context);
	if (quotaRes.error) return quotaRes;

	const { used: storageUsed, limit: storageLimit } = quotaRes.data;
	if (storageLimit === null) return { error: undefined, data: undefined };

	const percentUsed =
		storageLimit <= 0 ? 100 : (storageUsed / storageLimit) * 100;
	const threshold = constants.notifications.storageThresholds
		.filter((candidate) => percentUsed >= candidate)
		.at(-1);

	if (threshold === undefined) {
		return resolve(context, {
			definition: storageThresholdReachedNotification,
			key: mediaNotificationKeys.storage,
		});
	}

	const upsertRes = await upsert(context, {
		definition: storageThresholdReachedNotification,
		key: mediaNotificationKeys.storage,
		fingerprint: String(threshold),
		data: {
			thresholdPercent: threshold,
			percentUsed: Math.floor(percentUsed),
			storageUsed,
			storageLimit,
			storageRemaining: Math.max(0, storageLimit - storageUsed),
		},
	});
	if (upsertRes.error) return upsertRes;

	return { error: undefined, data: undefined };
};

export const checkStorageJob = defineJob({
	key: "core:check-storage",
	version: 1,
	input: z.null(),
	schedules: [
		{
			key: "automatic",
			cron: "0 0 * * *",
			timezone: "UTC",
			input: null,
		},
	],
	handler: async (args) => {
		const result = await checkStorage(args);
		if (result.error) throw new LucidError(result.error);
	},
});
