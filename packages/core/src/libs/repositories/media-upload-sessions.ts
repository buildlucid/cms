import type { LucidDatabase } from "../db/client/index.js";
import { mediaUploadSessionsTable } from "../db/tables/media-upload-sessions.js";
import StaticRepository from "./parents/static-repository.js";

export default class MediaUploadSessionsRepository extends StaticRepository<"lucid_media_upload_sessions"> {
	constructor(db: LucidDatabase) {
		super(db, mediaUploadSessionsTable);
	}

	/** Reserves a session while storage is contacted. A retry can recover an interrupted completion. */
	async claim(
		props: { sessionId: string; now: string } & (
			| { status: "completing"; userId: number }
			| { status: "aborted"; userId: number | null }
		),
	) {
		const stale = new Date(Date.parse(props.now) - 15 * 60_000).toISOString();
		let query = this.db
			.updateTable("lucid_media_upload_sessions")
			.set({ status: props.status, updated_at: props.now })
			.where("session_id", "=", props.sessionId)
			.where((eb) =>
				eb.or([
					//* Once cleanup starts, only another cleanup can retry it.
					props.status === "aborted"
						? eb("status", "in", ["active", "aborted"])
						: eb("status", "=", "active"),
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
