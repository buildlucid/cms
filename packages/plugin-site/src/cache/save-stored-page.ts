import type { ServiceContext } from "@lucidcms/core/types";
import type { IslandManifest } from "@lucidkiln/core";
import { storeKeys } from "../constants.js";
import type { PageStore } from "../types.js";
import type { StoredPage } from "./read-stored-page.js";
import storeLifetime from "./store-lifetime.js";

/** Stores a page's deferred islands in KV, and the page too unless the runtime keeps it. */
const saveStoredPage = async (props: {
	context: ServiceContext;
	store: PageStore;
	page: Omit<StoredPage, "expiresAt">;
	islands: IslandManifest;
	revalidate: number | undefined;
}) => {
	const { context, store } = props;
	const { ttlSeconds, expiresAt } = storeLifetime(props.revalidate);
	const page = { ...props.page, expiresAt };
	await Promise.all([
		store.type === "kv"
			? context.kv.set<StoredPage>(context, {
					key: store.key,
					value: page,
					hash: true,
					ttlSeconds,
				})
			: undefined,
		Object.keys(props.islands).length > 0
			? context.kv.setMany(context, {
					items: Object.entries(props.islands).map(([id, entry]) => ({
						key: storeKeys.island(id, context.contentGeneration),
						value: entry,
					})),
					hash: true,
					ttlSeconds,
				})
			: undefined,
	]);
	return page;
};

export default saveStoredPage;
