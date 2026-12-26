import { MediaRemovedFilesRepository } from "../../../libs/repositories/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import deleteFilesAfterCommit from "./delete-files-after-commit.js";

/**
 * Records an original file that media no longer uses, so a cleanup deletes it once
 * `retention.removedFiles` runs out. With no retention it's deleted after commit.
 */
const removeFile: ServiceFn<
	[{ key: string; adapterKey: string; size: number }],
	undefined
> = async (context, file) => {
	if (context.config.retention.removedFiles === 0) {
		await deleteFilesAfterCommit(context, [file]);
		return { error: undefined, data: undefined };
	}

	const MediaRemovedFiles = new MediaRemovedFilesRepository(context.db);

	const recordedRes = await MediaRemovedFiles.createSingle({
		data: {
			key: file.key,
			storage_adapter_key: file.adapterKey,
			file_size: file.size,
			removed_at: new Date().toISOString(),
		},
	});
	if (recordedRes.error) return recordedRes;

	return { error: undefined, data: undefined };
};

export default removeFile;
