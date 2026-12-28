import type { Translator } from "@lucidcms/core/types";
import {
	createKiln,
	type KilnCache,
	type KilnCallable,
	type KilnFunctions,
	type Loader,
	type RenderInfo,
	withRender,
} from "@lucidkiln/core";
import bindRenderCache from "../cache/bind-render-cache.js";
import propTypes from "../content/prop-types.js";
import bindSiteFunction from "../functions/bind-site-function.js";
import createReadFunctions from "../functions/create-read-functions.js";
import editable from "../functions/editable.js";
import footer from "../functions/footer.js";
import head from "../functions/head.js";
import isEditing from "../functions/is-editing.js";
import isPreview from "../functions/is-preview.js";
import notFound from "../functions/not-found.js";
import query from "../functions/query.js";
import redirect from "../functions/redirect.js";
import richTextHeadings from "../functions/rich-text-headings.js";
import richText from "../functions/rich-text.js";
import { getSiteFunctionSource } from "../functions/site-function-source.js";
import createTranslateFunction from "../functions/translate.js";
import createViteAssetFunction from "../functions/vite-asset.js";
import createViteFunction from "../functions/vite.js";
import type {
	SiteData,
	SiteExtension,
	SitePluginOptions,
	SiteState,
} from "../types.js";
import type { SiteConfig } from "./create-site-config.js";
import mergeKilnEntries, { type KilnEntryKind } from "./merge-kiln-entries.js";

type Callables = Record<string, KilnCallable<SiteState>>;
type SiteEntries = Omit<SiteExtension, "name">;

const createSiteKiln = (props: {
	loader: Loader;
	config: SiteConfig;
	options: SitePluginOptions;
	data: SiteData;
	/** Reads the `site` translation scope. */
	lookupTranslation: Translator["lookup"];
	cache?: KilnCache<SiteState>;
	cacheNamespace?: string;
}) => {
	const reads = createReadFunctions(props.config);
	const fragments = props.cache !== undefined;
	const bind = (callables: Callables): Callables => {
		const entries = { ...callables };
		for (const [name, callable] of Object.entries(callables)) {
			if (typeof callable === "function") continue;
			const source = getSiteFunctionSource(callable);
			const call = source ? bindSiteFunction(source, reads) : callable.call;
			entries[name] = withRender(
				(render: RenderInfo<SiteState>, ...args: never) =>
					call(bindRenderCache(render, { fragments }), ...args),
			);
		}
		return entries;
	};
	const functions = {
		...reads,
		richText,
		richTextHeadings,
		translate: createTranslateFunction({
			config: props.config,
			lookup: props.lookupTranslation,
			development: props.data.kind === "dev",
		}),
		editable,
		isPreview,
		isEditing,
		query,
		head,
		footer,
		notFound,
		redirect,
		vite: createViteFunction(props.data),
		viteAsset: createViteAssetFunction(props.data),
	} satisfies KilnFunctions;

	const kiln = props.options.kiln ?? {};
	const merge = <Value>(
		kind: KilnEntryKind,
		pick: (source: SiteEntries) => Record<string, Value> | undefined,
		builtIns?: Record<string, NoInfer<Value>>,
	) =>
		mergeKilnEntries({
			kind,
			builtIns,
			extensions: (kiln.extensions ?? []).map((extension) => ({
				name: extension.name,
				entries: pick(extension),
			})),
			own: pick(kiln),
		});

	return createKiln<SiteState>({
		loader: props.loader,
		cache: props.cache,
		cacheNamespace: props.cacheNamespace,
		timeZone: kiln.timeZone,
		debug: props.data.kind === "dev",
		globals: merge("global", (source) => source.globals, {
			locale: props.config.defaultLocale,
		}),
		functions: bind(merge("function", (source) => source.functions, functions)),
		filters: bind(merge("filter", (source) => source.filters)),
		tests: bind(merge("test", (source) => source.tests)),
		types: {
			...propTypes,
			...merge("type", (source) => source.types, propTypes),
		},
	});
};

export type SiteKiln = ReturnType<typeof createSiteKiln>;

export default createSiteKiln;
