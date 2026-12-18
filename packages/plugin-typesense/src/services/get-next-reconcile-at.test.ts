import { describe, expect, test } from "vitest";
import type {
	Generation,
	IndexState,
	PendingWork,
} from "../repositories/types.js";
import getNextReconcileAt from "./get-next-reconcile-at.js";

/** An index that built at ten and has nothing left to do. */
const settled: IndexState = {
	index_key: "pages",
	active_collection: "pages_1",
	building_collection: null,
	rebuild_id: null,
	rebuild_prepared: null,
	rebuild_requested: null,
	rebuild_completed: "2026-12-17T10:00:00.000Z",
	rebuild_processed: 0,
	lock_token: null,
	lock_until: null,
	last_error: null,
	last_success: "2026-12-17T10:00:00.000Z",
};
const after = "2026-12-17T10:30:00.000Z";

/** A context whose database answers the hint's reads with these rows. */
const createContext = (rows: {
	index?: IndexState;
	work?: PendingWork[];
	obsolete?: Generation;
}) =>
	({
		db: {
			query: (name: string) => ({
				first: async () => ({
					error: undefined,
					data:
						name === "typesense.index.find"
							? rows.index
							: name === "typesense.generation.obsolete"
								? rows.obsolete
								: undefined,
				}),
				many: async () => ({
					error: undefined,
					data: name === "typesense.work.next" ? (rows.work ?? []) : [],
				}),
			}),
		},
	}) as never;

const nextReconcileAt = (rows: Parameters<typeof createContext>[0]) =>
	getNextReconcileAt(createContext(rows), {
		options: { reconcileIntervalSeconds: 3600 },
		index: { key: "pages" },
		after,
	});

describe("when an index next needs reconciling", () => {
	test.each([
		["it has never synced", {}],
		[
			"it has no collection yet",
			{ index: { ...settled, active_collection: null } },
		],
		[
			"a build is unfinished",
			{ index: { ...settled, building_collection: "pages_2" } },
		],
		[
			"its last run failed",
			{ index: { ...settled, last_error: "Unreachable" } },
		],
		[
			"changes are pending",
			{
				index: settled,
				work: [
					{
						index_key: "pages",
						source_key: "page",
						document_id: 4,
						revision: "r1",
						cursor: 0,
					},
				],
			},
		],
		[
			"an old collection is left to delete",
			{
				index: settled,
				obsolete: { index_key: "pages", collection_name: "pages_0" },
			},
		],
	])("is now when %s", async (_, rows) => {
		await expect(nextReconcileAt(rows)).resolves.toEqual({
			error: undefined,
			data: new Date(after),
		});
	});

	test("is the periodic rebuild, or sooner when a held lease expires first", async () => {
		await expect(nextReconcileAt({ index: settled })).resolves.toEqual({
			error: undefined,
			data: new Date("2026-12-17T11:00:00.000Z"),
		});

		await expect(
			nextReconcileAt({
				index: {
					...settled,
					lock_token: "owner",
					lock_until: "2026-12-17T10:32:00.000Z",
				},
			}),
		).resolves.toEqual({
			error: undefined,
			data: new Date("2026-12-17T10:32:00.000Z"),
		});
	});
});
