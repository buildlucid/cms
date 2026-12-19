// https://developers.cloudflare.com/workers/cache/configuration/#cache-tag
const MAX_RESPONSE_TAGS = 1000;
const MAX_TAG_LENGTH = 1024;
const MAX_TAG_HEADER_LENGTH = 64 * 1024;

export const ALL_LUCID_TAG = "lucid:all";

/** Keeps Lucid's tags apart from any the Worker's own responses use. Cloudflare compares tags case-insensitively. */
export const toCacheTag = (tag: string) => `lucid:${tag}`;

export const validTag = (tag: string) =>
	tag.length <= MAX_TAG_LENGTH && /^[!-~]+$/.test(tag) && !tag.includes(",");

/** Includes the fallback tag for large purges and rejects dependencies Cloudflare would drop. */
export const getCacheTags = (dependencies: string[]) => {
	const tags = [ALL_LUCID_TAG, ...dependencies.map(toCacheTag)];
	return tags.every(validTag) && !exceedsCacheTagLimits(tags.join(","))
		? tags
		: undefined;
};

/** Check the final response after the framework has added its own tags. */
export const exceedsCacheTagLimits = (header: string) =>
	header.length > MAX_TAG_HEADER_LENGTH ||
	header.split(",").length > MAX_RESPONSE_TAGS;
