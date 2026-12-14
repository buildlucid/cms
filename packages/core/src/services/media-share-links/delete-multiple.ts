import { MediaShareLinksRepository } from "../../libs/repositories/index.js";
import { transactional } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import assertMediaAccess from "./helpers/assert-media-access.js";

const deleteMultiple: ServiceFn<
	[
		{
			mediaId: number;
		},
	],
	undefined
> = async (context, data) => {
	const mediaAccessRes = await assertMediaAccess(context, {
		mediaId: data.mediaId,
	});
	if (mediaAccessRes.error) return mediaAccessRes;

	const MediaShareLinks = new MediaShareLinksRepository(context.db);

	const deleteRes = await MediaShareLinks.deleteMultiple({
		where: [{ key: "media_id", operator: "=", value: data.mediaId }],
	});
	if (deleteRes.error) return deleteRes;

	return {
		error: undefined,
		data: undefined,
	};
};

export default transactional(deleteMultiple);
