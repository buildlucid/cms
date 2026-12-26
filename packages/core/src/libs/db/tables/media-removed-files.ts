import z from "zod";
import type { TimestampImmutable } from "../types.js";
import defineCoreTable from "./define-core-table.js";

export const mediaRemovedFilesTable = defineCoreTable(
	"lucid_media_removed_files",
	() => ({
		columns: {
			key: {
				schema: z.string(),
				type: "text",
			},
			storage_adapter_key: {
				schema: z.string(),
				type: "text",
			},
			file_size: {
				schema: z.number(),
				type: "bigint",
			},
			removed_at: {
				schema: z.union([z.string(), z.date()]),
				type: "timestamp",
			},
		},
	}),
);

/** A stored file no media uses anymore, kept until its retention runs out. */
export interface LucidMediaRemovedFiles {
	key: string;
	storage_adapter_key: string;
	file_size: number;
	removed_at: TimestampImmutable;
}
