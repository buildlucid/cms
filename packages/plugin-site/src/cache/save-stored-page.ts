import type { ServiceContext } from "@lucidcms/core/types";
import type { IslandManifest } from "@lucidkiln/core";
import { storeKeys } from "../constants.js";
import type { StoredPage } from "./read-stored-page.js";
import storeLifetime from "./store-lifetime.js";

/** Always store deferred islands. Omit the page key when the runtime stores the page itself. */
const saveStoredPage = async (props: {
	context: ServiceContext;
	key: string | undefined;
	page: Omit<StoredPage, "expiresAt">;
	islands: IslandManifest;
	revalidate: number | undefined;
}) => {
	const { context } = props;
	const { ttlSeconds, expiresAt } = storeLifetime(props.revalidate);
	const page = { ...props.page, expiresAt };
	await Promise.all([
		props.key
			? context.kv.set<StoredPage>(context, {
					key: props.key,
					value: page,
					hash: true,
					ttlSeconds,
				})
			: undefined,
		Object.keys(props.islands).length > 0
			? context.kv.setMany(context, {
					items: Object.entries(props.islands).map(([id, entry]) => ({
						key: storeKeys.island(id, context.cacheGeneration),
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
