import { LucidError } from "@lucidcms/core";
import type { LucidHookDocuments } from "@lucidcms/core/types";
import z from "zod";
import type { PluginOptionsInternal } from "../../types/types.js";
import getRouteVersionTypes from "../../utils/get-route-version-types.js";
import getTargetCollection from "../get-target-collection.js";
import refreshVersionRoute from "./helpers/refresh-version-route.js";

/** Repairs latest and environment routes using current references once pages are restored. */
const afterRestoreHandler =
	(
		options: PluginOptionsInternal,
	): LucidHookDocuments<"afterRestore">["handler"] =>
	async ({ context, toolkit, data, meta }) => {
		const targetCollectionRes = getTargetCollection({
			options,
			collectionKey: meta.collectionKey,
		});
		if (targetCollectionRes.error) {
			return;
		}

		const versionTypes = getRouteVersionTypes(meta.collection);
		const versions = await context.db
			.batch("pages.restored-versions.find", data.ids, (db, ids) =>
				db
					.selectFrom(meta.collectionTableNames.version)
					.select(["id", "document_id", "type"])
					.where("document_id", "in", ids)
					.where("type", "in", versionTypes)
					.orderBy("document_id"),
			)
			.many({
				schema: z.object({
					id: z.number(),
					document_id: z.number(),
					type: z.string(),
				}),
			});
		if (versions.error) throw new LucidError(versions.error);

		for (const version of versions.data) {
			const refreshed = await refreshVersionRoute(context, {
				collection: targetCollectionRes.data,
				collectionInstance: meta.collection,
				tables: meta.collectionTableNames,
				toolkit,
				scope: { type: "version", versionType: version.type },
				documentId: version.document_id,
				versionId: version.id,
			});
			if (refreshed.error) throw new LucidError(refreshed.error);
		}
		return;
	};

export default afterRestoreHandler;
