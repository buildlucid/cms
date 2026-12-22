import path from "node:path";
import { DEPENDENCY_FIELDS, LEAD_PACKAGE } from "../constants.ts";
import type { Changelog, LucidPackage, Manifest, Workspace } from "../types.ts";
import getLine from "../utils/get-line.ts";

/** Works out the shared version and the published packages from the repository's manifests. */
const createWorkspace = (
	manifests: Manifest[],
	readChangelog: (name: string, folder: string) => Changelog,
): Workspace => {
	const versions = new Map(
		manifests.flatMap(({ versioned, json }) =>
			versioned && json.name && json.version
				? [[json.name, json.version] as const]
				: [],
		),
	);
	const version = versions.get(LEAD_PACKAGE);
	if (!version) {
		throw new Error(`Could not find ${LEAD_PACKAGE} or its version.`);
	}

	const packages = manifests
		.flatMap(({ path: file, versioned, json }): LucidPackage[] => {
			if (!versioned || json.private || !json.name || !json.version) {
				return [];
			}

			const folder = path.dirname(file);
			return [
				{
					name: json.name,
					version: json.version,
					folder,
					dependsOn: DEPENDENCY_FIELDS.filter(
						(field) => field !== "devDependencies",
					)
						.flatMap((field) => Object.keys(json[field] ?? {}))
						.filter((dependency) => versions.has(dependency)),
					changelog: readChangelog(json.name, folder),
				},
			];
		})
		.toSorted(
			(a, b) =>
				Number(b.name === LEAD_PACKAGE) - Number(a.name === LEAD_PACKAGE) ||
				a.name.localeCompare(b.name),
		);

	return { version, line: getLine(version), manifests, packages, versions };
};

export default createWorkspace;
