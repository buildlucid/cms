import type { LucidDatabase } from "../db/client/index.js";
import { mediaRemovedFilesTable } from "../db/tables/media-removed-files.js";
import StaticRepository from "./parents/static-repository.js";

export default class MediaRemovedFilesRepository extends StaticRepository<"lucid_media_removed_files"> {
	constructor(db: LucidDatabase) {
		super(db, mediaRemovedFilesTable);
	}
}
