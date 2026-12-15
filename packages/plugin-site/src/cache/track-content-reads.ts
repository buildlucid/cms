import { contentCacheTags } from "@lucidcms/core/extension";
import type { ServiceContext, Toolkit } from "@lucidcms/core/types";
import { STORE_CACHE_TAG } from "../constants.js";
import readCacheTagTokens from "./read-cache-tag-tokens.js";

/** Captures tokens before content reads so concurrent changes invalidate stored pages; the request's memo keeps the first token each tag resolved to. */
const trackContentReads = async (toolkit: Toolkit, context: ServiceContext) => {
	const tracked = new Set<string>();

	const track = async (...tags: string[]) => {
		for (const tag of tags) tracked.add(tag);
		await readCacheTagTokens(context, tags);
	};
	// Read before the render, so a clear while it runs still makes the page stale.
	await track(STORE_CACHE_TAG);

	const trackToolkit = <T extends Toolkit>(source: T): T => {
		// Media and related documents a read includes rotate its tag through their references.
		const documents: Toolkit["documents"] = {
			...source.documents,
			getSingle: async (input) => {
				await track(
					...contentCacheTags.read(
						context.config.collections,
						input.collectionKey,
						input.version,
						input,
					),
				);
				return source.documents.getSingle(input);
			},
			getMultiple: async (input) => {
				await track(
					...contentCacheTags.read(
						context.config.collections,
						input.collectionKey,
						input.version,
						input,
					),
				);
				return source.documents.getMultiple(input);
			},
		};
		const media: Toolkit["media"] = {
			...source.media,
			// Media includes other media, such as active crops and video posters, so any media change makes the read stale.
			getSingle: async (input) => {
				await track(contentCacheTags.media);
				return source.media.getSingle(input);
			},
			getMultiple: async (input) => {
				await track(contentCacheTags.media);
				return source.media.getMultiple(input);
			},
			resolveUrl: async (input) => {
				await track(contentCacheTags.media);
				return source.media.resolveUrl(input);
			},
		};

		return {
			...source,
			documents,
			media,
			startTransaction: async () =>
				trackToolkit(await source.startTransaction()),
		};
	};

	return {
		toolkit: trackToolkit(toolkit),
		/** The tokens of every tag the page read, as they were before its first read of each. */
		tokens: () => readCacheTagTokens(context, [...tracked]),
	};
};

export default trackContentReads;
