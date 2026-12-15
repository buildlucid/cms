import type { QueryBuilderWhere } from "../../libs/db/query-builder/index.js";
import { copy } from "../../libs/i18n/index.js";
import { hasMultipartUploadSessions } from "../../libs/media-storage/resumable-upload-sessions.js";
import {
	MediaAwaitingSyncRepository,
	MediaUploadSessionsRepository,
} from "../../libs/repositories/index.js";
import type { LucidErrorData } from "../../types/errors.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import checkHasMediaStorage from "./checks/check-has-media-storage.js";

const completeUploadSession: ServiceFn<
	[
		{
			sessionId: string;
			/** Only the user who started a session can continue it. */
			userId: number;
			parts?: Array<{
				partNumber: number;
				etag: string;
				size?: number;
			}>;
		},
	],
	{
		key: string;
	}
> = async (context, data) => {
	const MediaUploadSessions = new MediaUploadSessionsRepository(context.db);
	const now = new Date().toISOString();
	const sessionRes = await MediaUploadSessions.claim({
		sessionId: data.sessionId,
		userId: data.userId,
		status: "completing",
		now,
	});
	if (sessionRes.error) return sessionRes;
	const session = sessionRes.data;
	if (!session) return { error: { status: 404 }, data: undefined };

	//* A retry can take over an interrupted completion. Only this attempt can finish or release its claim.
	const claim = [
		{ key: "session_id", operator: "=", value: data.sessionId },
		{ key: "status", operator: "=", value: "completing" },
		{ key: "updated_at", operator: "=", value: now },
	] satisfies QueryBuilderWhere<"lucid_media_upload_sessions">;
	let finished = false;
	try {
		const storageRes = await checkHasMediaStorage(context, {
			adapterKey: session.adapter_key,
		});
		if (storageRes.error) return storageRes;
		const storage = storageRes.data;
		let multipartError: LucidErrorData | undefined;
		if (session.protocol === "multipart-parts") {
			if (!hasMultipartUploadSessions(storage)) {
				return {
					error: {
						type: "basic",
						status: 400,
						message: copy(
							"server:core.media.upload.sessions.resumable.not.supported",
						),
					},
					data: undefined,
				};
			}
			if (!session.adapter_upload_id) {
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
			if (!data.parts?.length) {
				return {
					error: {
						type: "basic",
						status: 400,
						message: copy(
							"server:core.media.upload.sessions.parts.not.reconciled",
						),
					},
					data: undefined,
				};
			}

			const completeRes = await storage.completeUploadSession(context, {
				protocol: "multipart-parts",
				key: session.key,
				uploadId: session.adapter_upload_id,
				parts: data.parts,
			});
			multipartError = completeRes.error;
		} else if (storage.completeUploadSession) {
			const completeRes = await storage.completeUploadSession(
				context,
				session.protocol === "http"
					? {
							protocol: "http",
							key: session.key,
						}
					: {
							protocol: "tus",
							key: session.key,
							uploadId: session.adapter_upload_id ?? undefined,
						},
			);
			if (completeRes.error) return completeRes;
		}

		const metaRes = await storage.getMeta(context, {
			key: session.key,
		});
		//* A retry may find the provider already joined the parts on an earlier attempt.
		if (metaRes.error) {
			return { error: multipartError ?? metaRes.error, data: undefined };
		}

		//* A mismatched file must never be registered, even if its deletion needs retrying.
		if (metaRes.data.size !== session.file_size) {
			const aborted = await MediaUploadSessions.updateSingle({
				where: claim,
				data: { status: "aborted", updated_at: new Date().toISOString() },
				returning: ["session_id"],
				validation: { enabled: true },
			});
			if (aborted.error) return aborted;
			finished = true;
			await storage.delete(context, { key: session.key });
			return {
				error: {
					type: "basic",
					status: 400,
					message: copy("server:core.media.upload.size.mismatch"),
				},
				data: undefined,
			};
		}

		await using tx = await startTransaction(context);
		const Sessions = new MediaUploadSessionsRepository(tx.context.db);
		const MediaAwaitingSync = new MediaAwaitingSyncRepository(tx.context.db);
		const timestamp = new Date().toISOString();
		const completed = await Sessions.updateSingle({
			data: { status: "completed", updated_at: timestamp },
			where: claim,
			returning: ["session_id"],
			validation: { enabled: true },
		});
		if (completed.error) return completed;

		const awaitingSyncRes = await MediaAwaitingSync.createSingle({
			data: {
				key: session.key,
				adapter_key: session.adapter_key,
				public: session.public,
				timestamp,
			},
		});
		if (awaitingSyncRes.error) return awaitingSyncRes;

		await tx.commit();
		finished = true;
		return { error: undefined, data: { key: session.key } };
	} finally {
		if (!finished) {
			await MediaUploadSessions.updateSingle({
				where: claim,
				data: { status: "active", updated_at: new Date().toISOString() },
			});
		}
	}
};

export default completeUploadSession;
