import type { LucidPackage } from "../types.ts";
import runAttached from "../utils/run-attached.ts";
import getNpmTag from "./get-npm-tag.ts";
import type { PublishedVersion } from "./read-registry.ts";
import sortByDependencies from "./sort-by-dependencies.ts";

/** Publishes packages to npm, dependencies first. npm asks for 2FA when it needs it. */
const publishPackages = (
	packages: LucidPackage[],
	registry: Map<string, PublishedVersion[]>,
) => {
	for (const item of sortByDependencies(packages)) {
		runAttached("npm", [
			"publish",
			`--workspace=${item.folder}`,
			`--tag=${getNpmTag(item.version, registry.get(item.name) ?? [])}`,
			"--loglevel=error",
			"--progress=false",
		]);
	}
};

export default publishPackages;
