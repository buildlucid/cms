import semver from "semver";
import type { LucidPackage, Release } from "../types.ts";
import getLine from "../utils/get-line.ts";

/**
 * Groups packages by the tag they're released under. Packages at X.Y.0 share one, and each patched
 * package has its own.
 */
const getReleases = (packages: LucidPackage[]): Release[] =>
	Map.groupBy(packages, (item) =>
		semver.patch(item.version) === 0
			? `v${item.version}`
			: `${item.name}@${item.version}`,
	)
		.entries()
		.flatMap(([tag, items]): Release[] => {
			const [first] = items;
			if (!first) {
				return [];
			}

			return [
				{
					type: tag.startsWith("v") ? "shared" : "patch",
					tag,
					version: first.version,
					line: getLine(first.version),
					packages: items,
				},
			];
		})
		.toArray();

export default getReleases;
