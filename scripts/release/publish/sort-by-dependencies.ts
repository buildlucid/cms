import type { LucidPackage } from "../types.ts";

/** Orders packages so each comes after the ones it depends on. */
const sortByDependencies = (packages: LucidPackage[]): LucidPackage[] => {
	const byName = new Map(packages.map((item) => [item.name, item]));
	const visited = new Set<string>();
	const sorted: LucidPackage[] = [];

	const visit = (item: LucidPackage) => {
		if (visited.has(item.name)) {
			return;
		}
		visited.add(item.name);

		for (const name of item.dependsOn) {
			const dependency = byName.get(name);
			if (dependency) {
				visit(dependency);
			}
		}
		sorted.push(item);
	};

	for (const item of packages) {
		visit(item);
	}
	return sorted;
};

export default sortByDependencies;
