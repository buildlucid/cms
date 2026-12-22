import path from "node:path";
import semver from "semver";
import type { Bump, LucidPackage, Workspace } from "../types.ts";
import getShortName from "../utils/get-short-name.ts";

const findPackage = (workspace: Workspace, name: string): LucidPackage => {
	const found = workspace.packages.find(
		(item) =>
			name === item.name ||
			name === getShortName(item.name) ||
			name === path.basename(item.folder),
	);
	if (!found) {
		throw new Error(`There's no published package called "${name}".`);
	}

	return found;
};

const resolveSharedVersion = (current: string, target: string): string => {
	if (target === "minor" || target === "major") {
		const version = semver.inc(current, target);
		if (!version) {
			throw new Error(`"${current}" is not a valid version.`);
		}

		return version;
	}

	const version = semver.valid(target);
	if (!version) {
		throw new Error(
			`"${target}" isn't minor, major, patch or a version such as 0.22.0.`,
		);
	}
	if (semver.patch(version) !== 0 || semver.prerelease(version)) {
		throw new Error(
			`${version} can't be shared by every package. Use a version ending in .0, or patch the packages that need it.`,
		);
	}
	if (!semver.gt(version, current)) {
		throw new Error(`${version} isn't newer than ${current}.`);
	}

	return version;
};

/**
 * Works out new versions from `minor`, `major`, an exact version, or `patch` and package names.
 * Packages can be named as `sharp`, `plugin-sharp` or `@lucidcms/sharp`.
 *
 * @example
 * resolveBump(workspace, ["patch", "sharp", "s3"]);
 */
const resolveBump = (
	workspace: Workspace,
	[target = "", ...names]: string[],
): Bump => {
	if (target === "patch") {
		if (names.length === 0) {
			throw new Error("Name the packages to patch, such as: patch sharp s3");
		}

		return {
			type: "patch",
			versions: new Map(
				names.map((name) => {
					const item = findPackage(workspace, name);
					const version = semver.inc(item.version, "patch");
					if (!version) {
						throw new Error(`"${item.version}" is not a valid version.`);
					}

					return [item.name, version];
				}),
			),
		};
	}

	if (names.length > 0) {
		throw new Error(
			`Only patches take package names. ${target} moves every package.`,
		);
	}

	const version = resolveSharedVersion(workspace.version, target);
	return {
		type: "shared",
		versions: new Map(
			[...workspace.versions.keys()].map((name) => [name, version]),
		),
	};
};

export default resolveBump;
