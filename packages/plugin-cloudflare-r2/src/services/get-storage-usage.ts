import { LucidError } from "@lucidcms/core";
import type {
	MediaStorageAdapterServiceGetStorageUsage,
	MediaStorageUsage,
} from "@lucidcms/core/types";
import { PLATFORM_BINDING, PLUGIN_KEY } from "../constants.js";

type PlatformService = {
	mediaUsage(): Promise<MediaStorageUsage>;
};

/**
 * Reads the limit that Lucid Hosting sets from a site's plan. R2 has none of its own. Hosting answers
 * from the site's database, so it can't while a transaction holds it.
 */
const getStorageUsage: MediaStorageAdapterServiceGetStorageUsage = async (
	context,
) => {
	const platform = context.env?.[PLATFORM_BINDING] as
		| PlatformService
		| undefined;
	if (!platform) return null;

	if (context.db.isTransaction) {
		throw new LucidError({
			message: "Read the media storage usage outside a transaction.",
			scope: PLUGIN_KEY,
		});
	}

	return platform.mediaUsage();
};

export default getStorageUsage;
