import stampChangelog from "../changelog/stamp-changelog.ts";
import type { Bump, LucidPackage, Workspace } from "../types.ts";

/** Returns the packages a bump moves, with their new versions and changelogs. */
const bumpPackages = (workspace: Workspace, bump: Bump): LucidPackage[] =>
	workspace.packages.flatMap((item) => {
		const version = bump.versions.get(item.name);
		if (!version) {
			return [];
		}

		return [
			{
				...item,
				version,
				changelog: {
					...item.changelog,
					content: stampChangelog(item.changelog.content, version),
				},
			},
		];
	});

export default bumpPackages;
