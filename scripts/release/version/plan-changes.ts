import { ANY_VERSION, DEPENDENCY_FIELDS } from "../constants.ts";
import type { Bump, VersionChange, Workspace } from "../types.ts";

/**
 * Lists the `package.json` values a bump changes: each bumped package's version, and its and the
 * templates' ranges on other Lucid packages. Published packages that aren't bumped keep theirs.
 */
const planChanges = (workspace: Workspace, bump: Bump): VersionChange[] => {
	const changes: VersionChange[] = [];

	for (const { path, versioned, json } of workspace.manifests) {
		if (versioned) {
			const version = json.name && bump.versions.get(json.name);
			if (!version) {
				continue;
			}
			changes.push({ path, field: "version", to: version });
		}

		for (const field of DEPENDENCY_FIELDS) {
			for (const [dependency, range] of Object.entries(json[field] ?? {})) {
				const version =
					bump.versions.get(dependency) ?? workspace.versions.get(dependency);
				if (!version || range === ANY_VERSION || range === `~${version}`) {
					continue;
				}
				changes.push({ path, field, dependency, to: `~${version}` });
			}
		}
	}

	return changes;
};

export default planChanges;
