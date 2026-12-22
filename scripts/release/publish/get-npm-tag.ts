import semver from "semver";
import getLine from "../utils/get-line.ts";
import type { PublishedVersion } from "./read-registry.ts";

/**
 * Returns the npm tag to publish a version with. npm only accepts `latest` for the highest
 * version, so patches to older lines get their own, such as `latest-0.21`.
 */
const getNpmTag = (version: string, published: PublishedVersion[]): string => {
	const hasHigher = published.some(
		(item) =>
			!item.deprecated &&
			!semver.prerelease(item.version) &&
			semver.gt(item.version, version),
	);

	return hasHigher ? `latest-${getLine(version)}` : "latest";
};

export default getNpmTag;
