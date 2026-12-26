import z from "zod";
import defineJob from "../../../libs/jobs/define-job.js";
import type { JobService } from "../../../libs/jobs/types.js";
import {
	MediaRemovedFilesRepository,
	MediaRepository,
} from "../../../libs/repositories/index.js";
import { LucidError } from "../../../utils/errors/index.js";
import checkHasMediaStorage from "../checks/check-has-media-storage.js";

const input = z.object({ key: z.string().min(1) });

const deleteRemovedFile: JobService<z.infer<typeof input>> = async ({
	context,
	input,
}) => {
	const Media = new MediaRepository(context.db);
	const MediaRemovedFiles = new MediaRemovedFilesRepository(context.db);

	const claimedRes = await MediaRemovedFiles.deleteSingle({
		where: [
			{ key: "key", operator: "=", value: input.key },
			{
				key: "removed_at",
				operator: "<",
				value: new Date(
					Date.now() -
						context.config.retention.removedFiles * 24 * 60 * 60 * 1000,
				).toISOString(),
			},
		],
		returning: ["storage_adapter_key"],
	});
	if (claimedRes.error) return claimedRes;
	if (!claimedRes.data) return { error: undefined, data: undefined };

	const mediaRes = await Media.selectSingle({
		select: ["id"],
		where: [{ key: "key", operator: "=", value: input.key }],
	});
	if (mediaRes.error) return mediaRes;
	if (mediaRes.data) return { error: undefined, data: undefined };

	const storageRes = await checkHasMediaStorage(context, {
		adapterKey: claimedRes.data.storage_adapter_key,
	});
	if (storageRes.error) return storageRes;

	return storageRes.data.delete(context, { key: input.key });
};

export const deleteRemovedFileJob = defineJob({
	key: "core:delete-removed-file",
	version: 1,
	input,
	transaction: true,
	handler: async (args) => {
		const result = await deleteRemovedFile(args);
		if (result.error) throw new LucidError(result.error);
	},
	describe: ({ input: { key } }) => ({ key }),
});
