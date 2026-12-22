import checkbox from "@inquirer/checkbox";
import input from "@inquirer/input";
import select from "@inquirer/select";
import pc from "picocolors";
import getSection from "../changelog/get-section.ts";
import { UNRELEASED } from "../constants.ts";
import type { Bump, Workspace } from "../types.ts";
import getReleaseBranch from "../utils/get-release-branch.ts";
import getShortName from "../utils/get-short-name.ts";
import resolveBump from "./resolve-bump.ts";

const promptPatch = async (workspace: Workspace): Promise<Bump> => {
	const choices = workspace.packages
		.filter((item) => getSection(item.changelog.content, UNRELEASED))
		.map((item) => {
			const bump = resolveBump(workspace, ["patch", item.name]);
			return {
				name: `${getShortName(item.name)}  ${pc.dim(`${item.version} →`)} ${pc.cyan(bump.versions.get(item.name))}`,
				short: getShortName(item.name),
				value: item.name,
				checked: true,
			};
		});
	if (choices.length === 0) {
		throw new Error(
			`Nothing to patch. Add notes under "## ${UNRELEASED}" in the package's changelog first.`,
		);
	}

	const names = await checkbox({
		message: "Which packages are you patching?",
		choices,
		required: true,
	});
	return resolveBump(workspace, ["patch", ...names]);
};

const promptVersion = async (workspace: Workspace): Promise<Bump> => {
	const version = await input({
		message: "Version for every package:",
		validate: (value) => {
			try {
				resolveBump(workspace, [value.trim()]);
				return true;
			} catch (error) {
				return error instanceof Error ? error.message : "Invalid version.";
			}
		},
	});

	return resolveBump(workspace, [version.trim()]);
};

/** Asks what to release. On a release branch that's always a patch, so it asks for packages. */
const promptBump = async (
	workspace: Workspace,
	branch: string,
): Promise<Bump> => {
	if (branch === getReleaseBranch(workspace.line)) {
		return promptPatch(workspace);
	}

	const shared = (["minor", "major"] as const).map((type) => {
		const version = resolveBump(workspace, [type]).versions.values().next();
		return {
			name: `${type.padEnd(6)} ${pc.cyan(version.value)}`,
			short: type,
			value: type,
			description:
				type === "minor"
					? "New features. Moves every package."
					: "A milestone or breaking changes. Moves every package.",
		};
	});
	const type = await select({
		message: `Lucid is at ${pc.cyan(workspace.version)}. What are you releasing?`,
		choices: [
			...shared,
			{
				name: "patch",
				value: "patch",
				description: `Fixes for the packages you choose. Runs on ${getReleaseBranch(workspace.line)}.`,
			},
			{
				name: "custom",
				value: "custom",
				description: "Type the version, such as 0.22.0. Moves every package.",
			},
		],
	});

	if (type === "patch") {
		return promptPatch(workspace);
	}
	if (type === "custom") {
		return promptVersion(workspace);
	}
	return resolveBump(workspace, [type]);
};

export default promptBump;
