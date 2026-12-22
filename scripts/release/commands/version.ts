import { writeFileSync } from "node:fs";
import path from "node:path";
import confirm from "@inquirer/confirm";
import pc from "picocolors";
import getSection from "../changelog/get-section.ts";
import writeReleaseNotes from "../changelog/write-release-notes.ts";
import { ROOT, UNRELEASED } from "../constants.ts";
import getReleases from "../publish/get-releases.ts";
import type { Bump, LucidPackage, Workspace } from "../types.ts";
import getShortName from "../utils/get-short-name.ts";
import run from "../utils/run.ts";
import tryRun from "../utils/try-run.ts";
import {
	getNotesRow,
	icons,
	printChecks,
	printMessage,
	printNext,
	printSection,
	printTitle,
	type Row,
} from "../utils/ui.ts";
import applyChanges from "../version/apply-changes.ts";
import bumpPackages from "../version/bump-packages.ts";
import getVersionChecks from "../version/get-version-checks.ts";
import planChanges from "../version/plan-changes.ts";
import promptBump from "../version/prompt-bump.ts";
import resolveBump from "../version/resolve-bump.ts";
import readWorkspace from "../workspace/read-workspace.ts";

const printPlan = (workspace: Workspace, bump: Bump) => {
	const changed: LucidPackage[] = [];
	const unchanged: LucidPackage[] = [];
	for (const item of workspace.packages) {
		if (bump.versions.has(item.name)) {
			const hasNotes = getSection(item.changelog.content, UNRELEASED);
			(hasNotes ? changed : unchanged).push(item);
		}
	}

	if (bump.type === "patch") {
		printSection(
			"Packages",
			[...changed, ...unchanged].map((item) => ({
				icon: icons.change,
				label: getShortName(item.name),
				detail: `${item.version} → ${bump.versions.get(item.name)}`,
			})),
		);
		return;
	}

	const rows: Row[] = [
		{
			icon: icons.change,
			label: `${changed.length + unchanged.length} packages`,
			detail: `${workspace.version} → ${bump.versions.values().next().value}`,
		},
		{
			icon: icons.note,
			label: `${changed.length} with changes`,
			detail: changed.map((item) => getShortName(item.name)).join(", "),
		},
		{
			icon: icons.idle,
			label: `${unchanged.length} without`,
			detail: 'marked "No changes" in their changelogs',
		},
	];
	printSection("Packages", rows);
};

/**
 * Sets new versions, stamps changelogs and updates the lockfile. It never commits, tags or
 * publishes. Release notes are written for review either way.
 */
const version = async (options: {
	target: string[];
	dryRun: boolean;
	yes: boolean;
}) => {
	const workspace = readWorkspace();
	const branch = run("git", ["branch", "--show-current"]);

	printTitle("Lucid release: set versions", options.dryRun);

	const bump =
		options.target.length > 0
			? resolveBump(workspace, options.target)
			: await promptBump(workspace, branch);

	tryRun("git", ["fetch", "origin"]);
	const checks = await getVersionChecks(workspace, bump, branch);
	const packages = bumpPackages(workspace, bump);
	const changes = planChanges(workspace, bump);
	const releases = getReleases(packages);

	printChecks(checks);
	printPlan(workspace, bump);

	if (!options.dryRun) {
		if (checks.some((check) => !check.passed)) {
			printMessage(icons.failed, "Fix the failed checks and run this again.\n");
			process.exitCode = 1;
			return;
		}
		if (!options.yes) {
			console.log();
			const confirmed = await confirm({ message: "Write these versions?" });
			if (!confirmed) {
				printMessage(icons.idle, "Nothing was changed.\n");
				return;
			}
		}

		applyChanges(changes);
		for (const { changelog } of packages) {
			writeFileSync(path.join(ROOT, changelog.path), changelog.content);
		}
	}

	printSection(
		"Release notes",
		releases.map((release) => getNotesRow(writeReleaseNotes(release))),
	);

	if (options.dryRun) {
		printMessage(icons.idle, `Dry run. Only the release notes were written.\n`);
		return;
	}

	const locked = tryRun("npm", [
		"install",
		"--package-lock-only",
		"--ignore-scripts",
	]);
	printMessage(
		icons.done,
		`Updated versions${locked === undefined ? "" : ", package-lock.json"} and changelogs.`,
	);
	if (locked === undefined) {
		printMessage(
			icons.warning,
			"Could not update package-lock.json. Run npm install before you commit.",
		);
	}

	const names = releases
		.map(({ tag }) => getShortName(tag).replace("@", " "))
		.join(", ");
	printNext([
		"Read the release notes. To change them, edit the changelogs.",
		`Commit: ${pc.cyan(`git commit -am "Released ${names}"`)}`,
		`Push, then publish: ${pc.cyan("npm run release:publish")}`,
	]);
};

export default version;
