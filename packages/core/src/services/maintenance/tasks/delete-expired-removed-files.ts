import { enqueueJobs } from "../../../libs/jobs/enqueue.js";
import { MediaRemovedFilesRepository } from "../../../libs/repositories/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import { deleteRemovedFileJob } from "../../media/jobs/delete-removed-file.js";

/** Queues stored files that media stopped using longer ago than their retention for deletion. */
const deleteExpiredRemovedFiles: ServiceFn<[], undefined> = async (context) => {
	const MediaRemovedFiles = new MediaRemovedFilesRepository(context.db);

	const expiredRes = await MediaRemovedFiles.selectMultiple({
		select: ["key"],
		where: [
			{
				key: "removed_at",
				operator: "<",
				value: new Date(
					Date.now() -
						context.config.retention.removedFiles * 24 * 60 * 60 * 1000,
				).toISOString(),
			},
		],
		validation: {
			enabled: true,
		},
	});
	if (expiredRes.error) return expiredRes;

	if (expiredRes.data.length === 0) {
		return {
			error: undefined,
			data: undefined,
		};
	}

	const queueRes = await enqueueJobs(context, {
		job: deleteRemovedFileJob,
		payload: expiredRes.data.map((file) => ({ key: file.key })),
	});
	if (queueRes.error) return queueRes;

	return {
		error: undefined,
		data: undefined,
	};
};

export default deleteExpiredRemovedFiles;
