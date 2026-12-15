import { copy } from "../../libs/i18n/index.js";
import type { MediaStorageAdapterAbortUploadSessionParams } from "../../libs/media-storage/types.js";
import { MediaUploadSessionsRepository } from "../../libs/repositories/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import checkHasMediaStorage from "./checks/check-has-media-storage.js";

const abortUploadSession: ServiceFn<
	[
		{
			sessionId: string;
			/** Only the user who started a session can abort it. Null is maintenance, which aborts any expired session. */
			userId: number | null;
		},
	],
	undefined
> = async (context, data) => {
	const MediaUploadSessions = new MediaUploadSessionsRepository(context.db);
	//* Keep the aborted session until cleanup succeeds so another request can retry it.
	const sessionRes = await MediaUploadSessions.claim({
		...data,
		status: "aborted",
		now: new Date().toISOString(),
	});
	if (sessionRes.error) return sessionRes;
	if (!sessionRes.data) {
		if (data.userId === null) return { error: undefined, data: undefined };
		return { error: { status: 404 }, data: undefined };
	}

	const storageRes = await checkHasMediaStorage(context, {
		adapterKey: sessionRes.data.adapter_key,
	});
	if (storageRes.error) return storageRes;
	const storage = storageRes.data;

	if (storage.abortUploadSession) {
		const adapterUploadId = sessionRes.data.adapter_upload_id;
		let abortParams: MediaStorageAdapterAbortUploadSessionParams;
		if (sessionRes.data.protocol === "multipart-parts") {
			if (!adapterUploadId) {
				return {
					error: {
						type: "basic",
						status: 400,
						message: copy(
							"server:core.media.upload.sessions.missing.adapter.upload.id",
						),
					},
					data: undefined,
				};
			}
			abortParams = {
				protocol: "multipart-parts",
				key: sessionRes.data.key,
				uploadId: adapterUploadId,
			};
		} else if (sessionRes.data.protocol === "tus") {
			abortParams = {
				protocol: "tus",
				key: sessionRes.data.key,
				uploadId: adapterUploadId ?? undefined,
			};
		} else {
			abortParams = { protocol: "http", key: sessionRes.data.key };
		}
		const abortRes = await storage.abortUploadSession(context, abortParams);
		//* Already joined multipart uploads have no remaining parts, but the object still needs deleting.
		if (
			abortRes.error &&
			!(
				abortParams.protocol === "multipart-parts" &&
				abortRes.error.status === 404
			)
		) {
			return abortRes;
		}
	}

	const deleteMediaRes = await storage.delete(context, {
		key: sessionRes.data.key,
	});
	if (deleteMediaRes.error) return deleteMediaRes;
	const deleted = await MediaUploadSessions.deleteSingle({
		where: [
			{ key: "session_id", operator: "=", value: data.sessionId },
			{ key: "status", operator: "=", value: "aborted" },
		],
	});
	if (deleted.error) return deleted;

	return {
		error: undefined,
		data: undefined,
	};
};

export default abortUploadSession;
