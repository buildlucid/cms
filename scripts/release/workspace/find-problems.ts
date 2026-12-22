import semver from "semver";
import { ANY_VERSION, DEPENDENCY_FIELDS, UNRELEASED } from "../constants.ts";
import type { Workspace } from "../types.ts";
import getLine from "../utils/get-line.ts";

const unreleasedHeading = /^##[^#].*unreleased.*$/gim;

/** Lists what would make a release wrong, such as a package on another minor. */
const findProblems = (workspace: Workspace): string[] => {
	const problems: string[] = [];
	const sharedRange = `~${workspace.line}.0-0`;

	for (const { path, versioned, json } of workspace.manifests) {
		if (versioned && json.version && getLine(json.version) !== workspace.line) {
			problems.push(
				`${path}: version ${json.version} should be ${workspace.line}.x, like core`,
			);
		}

		for (const field of DEPENDENCY_FIELDS) {
			for (const [name, range] of Object.entries(json[field] ?? {})) {
				const version = workspace.versions.get(name);
				if (!version || (range === ANY_VERSION && !versioned)) {
					continue;
				}
				if (
					!semver.satisfies(version, range) ||
					!semver.subset(range, sharedRange, { includePrerelease: true })
				) {
					problems.push(
						`${path}: ${field} has ${name} at ${range}, which should be ~${version}`,
					);
				}
			}
		}
	}

	for (const { changelog } of workspace.packages) {
		const headings = changelog.content.match(unreleasedHeading) ?? [];
		const unexpected = headings.find(
			(heading) => heading.trim() !== `## ${UNRELEASED}`,
		);

		if (unexpected) {
			problems.push(
				`${changelog.path}: "${unexpected.trim()}" should be "## ${UNRELEASED}"`,
			);
		} else if (headings.length > 1) {
			problems.push(
				`${changelog.path}: has ${headings.length} "## ${UNRELEASED}" sections, and should have one`,
			);
		}
	}

	return problems;
};

export default findProblems;
