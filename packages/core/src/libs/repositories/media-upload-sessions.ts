import type { LucidDatabase } from "../db/client/index.js";
import { mediaUploadSessionsTable } from "../db/tables/media-upload-sessions.js";
import StaticRepository from "./parents/static-repository.js";

const COMPLETION_TIMEOUT_MS = 15 * 60_000;

export default class MediaUploadSessionsRepository extends StaticRepository<"lucid_media_upload_sessions"> {
	constructor(db: LucidDatabase) {
		super(db, mediaUploadSessionsTable);
	}

	/** Reading a resumable session must not extend or release an interrupted claim. */
	async selectForResume(props: { sessionId: string; userId: number }) {
		const now = Date.now();
		const stale = new Date(now - COMPLETION_TIMEOUT_MS).toISOString();
		const query = this.db
			.selectFrom("lucid_media_upload_sessions")
			.select([
				"session_id",
				"key",
				"adapter_key",
				"adapter_upload_id",
				"protocol",
				"client_data",
				"part_size",
				"expires_at",
			])
			.where("session_id", "=", props.sessionId)
			.where("created_by", "=", props.userId)
			.where("expires_at", ">", new Date(now).toISOString())
			.where((eb) =>
				eb.or([
					eb("status", "=", "active"),
					eb.and([
						eb("status", "=", "completing"),
						eb("updated_at", "<", stale),
					]),
				]),
			);

		const exec = await this.executeQuery(() => query.executeTakeFirst(), {
			method: "selectForResume",
		});
		if (exec.response.error) return exec.response;
		return this.validateResponse(exec, {
			enabled: true,
			mode: "single",
			select: [
				"session_id",
				"key",
				"adapter_key",
				"adapter_upload_id",
				"protocol",
				"client_data",
				"part_size",
				"expires_at",
			],
		});
	}

	/** Reserves a session while storage is contacted. A retry can recover an interrupted completion. */
	async claim(
		props: { sessionId: string; now: string } & (
			| { status: "completing"; userId: number }
			| { status: "aborted"; userId: number | null }
		),
	) {
		const stale = new Date(
			Date.parse(props.now) - COMPLETION_TIMEOUT_MS,
		).toISOString();
		let query = this.db
			.updateTable("lucid_media_upload_sessions")
			.set({ status: props.status, updated_at: props.now })
			.where("session_id", "=", props.sessionId)
			.where((eb) =>
				eb.or([
					//* Once cleanup starts, only another cleanup can retry it.
					eb(
						"status",
						"in",
						props.status === "aborted" ? ["active", "aborted"] : ["active"],
					),
					eb.and([
						eb("status", "=", "completing"),
						eb("updated_at", "<", stale),
					]),
				]),
			);
		if (props.userId === null) {
			query = query.where("expires_at", "<", props.now);
		} else {
			query = query.where("created_by", "=", props.userId);
		}
		if (props.status === "completing") {
			query = query.where("expires_at", ">", props.now);
		}

		const claimed = query.returning([
			"key",
			"adapter_key",
			"adapter_upload_id",
			"public",
			"protocol",
			"file_size",
		]);
		const exec = await this.executeQuery(() => claimed.executeTakeFirst(), {
			method: "claim",
		});
		return exec.response;
	}
}
