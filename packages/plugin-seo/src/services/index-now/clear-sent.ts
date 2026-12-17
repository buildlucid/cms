import { copy } from "@lucidcms/core";
import type { ServiceFn } from "@lucidcms/core/types";
import { indexNow } from "../../constants.js";
import type { IndexNowTables } from "./tables.js";

/**
 * Settles URLs IndexNow accepted: listed rows stop being pending and unlisted rows are removed.
 * Only rows marked by `revision` or before, so a row marked again while it was sent stays pending.
 */
const clearSent: ServiceFn<
	[{ urls: string[]; revision: number }],
	undefined
> = async (context, data) => {
	try {
		const adapter = context.config.db;
		const yes = adapter.getDefault("boolean", "true");
		const no = adapter.getDefault("boolean", "false");

		const settleRes = await context.db
			.batch("seo.index-now.urls.settle", data.urls, (db, urls) =>
				db
					.$extendTables<IndexNowTables>()
					.updateTable(indexNow.urlsTable)
					.set({ pending: no })
					.where("url", "in", urls)
					.where("listed", "=", yes)
					.where("revision", "<=", data.revision),
			)
			.run();
		if (settleRes.error) return settleRes;

		const removeRes = await context.db
			.batch("seo.index-now.urls.remove", data.urls, (db, urls) =>
				db
					.$extendTables<IndexNowTables>()
					.deleteFrom(indexNow.urlsTable)
					.where("url", "in", urls)
					.where("listed", "=", no)
					.where("revision", "<=", data.revision),
			)
			.run();
		if (removeRes.error) return removeRes;

		return { error: undefined, data: undefined };
	} catch (_error) {
		return {
			error: {
				type: "basic",
				status: 500,
				message: copy("server:plugin.seo.index.now.urls.failed"),
			},
			data: undefined,
		};
	}
};

export default clearSent;
