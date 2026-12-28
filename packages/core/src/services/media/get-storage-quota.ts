import type { MediaStorageQuota } from "../../libs/media-storage/types.js";
import type { ServiceFn } from "../../utils/services/types.js";
import getStorageUsage from "./get-storage-usage.js";

/**
 * Returns the bytes used and the limit they count toward, or null when there is none. With both a
 * configured limit and one from a storage adapter, it's the one with the least room left. Call it
 * outside a transaction.
 */
const getStorageQuota: ServiceFn<[], MediaStorageQuota> = async (context) => {
	const [usage, ...adapters] = await Promise.all([
		getStorageUsage(context),
		...context.mediaStorage.map((adapter) =>
			adapter.getStorageUsage?.(context),
		),
	]);
	if (usage.error) return usage;

	const used = usage.data.total;
	const configuredLimit = context.config.media.limits.storageBytes;
	const limits = adapters.flatMap((result) => result?.data ?? []);
	if (configuredLimit !== false) {
		limits.push({ usedBytes: used, limitBytes: configuredLimit });
	}
	const tightest = limits
		.toSorted(
			(a, b) => a.limitBytes - a.usedBytes - (b.limitBytes - b.usedBytes),
		)
		.at(0);

	return {
		error: undefined,
		data: {
			used: tightest?.usedBytes ?? used,
			limit: tightest?.limitBytes ?? null,
		},
	};
};

export default getStorageQuota;
