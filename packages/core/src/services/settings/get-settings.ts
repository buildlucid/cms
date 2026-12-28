import constants from "../../constants/constants.js";
import isEmailSimulated from "../../libs/email/is-simulated.js";
import { settingsFormatter } from "../../libs/formatters/index.js";
import type { MediaStorageQuota } from "../../libs/media-storage/types.js";
import type { LucidActor } from "../../types/hono.js";
import type { Settings, SettingsInclude } from "../../types/response.js";
import { getSiteUrl, getSiteUrls } from "../../utils/helpers/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import getStorageQuota from "../media/get-storage-quota.js";
import getProcessedImageCount from "../processed-images/get-count.js";

const getSettings: ServiceFn<
	[
		{
			includes?: SettingsInclude[];
			authUser: LucidActor;
		},
	],
	Settings
> = async (context, data) => {
	let mediaStorage: MediaStorageQuota = {
		used: 0,
		limit: null,
	};
	let processedImageCount = 0;
	if (data.includes?.includes("media")) {
		const [processedImageCountRes, mediaStorageRes] = await Promise.all([
			getProcessedImageCount(context),
			getStorageQuota(context),
		]);
		if (processedImageCountRes.error) return processedImageCountRes;
		if (mediaStorageRes.error) return mediaStorageRes;

		mediaStorage = mediaStorageRes.data;
		processedImageCount = processedImageCountRes.data;
	}

	const defaultTemplates = Object.values(constants.email.templates).map(
		(template) => template.key,
	);
	const preRenderedTemplates = context.config.email.templates
		? Object.keys(context.config.email.templates)
		: [];
	const emailTemplates = Array.from(
		new Set([...defaultTemplates, ...preRenderedTemplates]),
	);

	return {
		error: undefined,
		data: settingsFormatter.formatSingle({
			settings: {
				mediaStorage,
				processedImageCount,
				mediaStorageAdapterEnabled: context.mediaStorage.length > 0,
				mediaStorageAdapterKeys: context.mediaStorage.map(
					(adapter) => adapter.key,
				),
				emailAdapterKey: context.email.key,
				captchaAdapterKey: context.captcha?.key ?? null,
				cdnAdapterKey: context.cdn?.key ?? null,
				emailSimulated: isEmailSimulated(context),
				emailTemplates,
				mediaDeliveryAdapterKey: context.mediaDelivery.key,
				runtimeKey: context.runtimeContext?.runtime ?? null,
				queueKey: context.queue.key,
				kvKey: context.kv.key,
				databaseKey: context.config.db.adapter,
				siteUrl: getSiteUrl(context.config),
				siteUrls: getSiteUrls(context.config),
			},
			config: context.config,
			translate: context.translate,
			includes: data.includes,
			authUser: data.authUser,
		}),
	};
};

export default getSettings;
