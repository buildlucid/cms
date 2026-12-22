import confirm from "@inquirer/confirm";
import pc from "picocolors";
import writeReleaseNotes from "../changelog/write-release-notes.ts";
import { MAIN_BRANCH } from "../constants.ts";
import buildPackages from "../publish/build-packages.ts";
import createGithubRelease from "../publish/create-github-release.ts";
import createReleaseBranch from "../publish/create-release-branch.ts";
import getNpmTag from "../publish/get-npm-tag.ts";
import getPublishChecks from "../publish/get-publish-checks.ts";
import planPublish, { type ReleasePlan } from "../publish/plan-publish.ts";
import publishPackages from "../publish/publish-packages.ts";
import readRegistry, {
	type PublishedVersion,
} from "../publish/read-registry.ts";
import type { LucidPackage, PackageJson, Workspace } from "../types.ts";
import getLine from "../utils/get-line.ts";
import getReleaseBranch from "../utils/get-release-branch.ts";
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
import readWorkspace from "../workspace/read-workspace.ts";

const getNpmRows = (
	plans: ReleasePlan[],
	registry: Map<string, PublishedVersion[]>,
): Row[] =>
	plans.flatMap(({ release, unpublished }): Row[] => {
		const getLabel = (packages: LucidPackage[]) =>
			release.type === "patch"
				? packages.map((item) => getShortName(item.name)).join(", ")
				: `${packages.length} ${packages.length === 1 ? "package" : "packages"}`;
		const published = release.packages.filter(
			(item) => !unpublished.includes(item),
		);
		const [first] = unpublished;

		return [
			...(published.length > 0
				? [
						{
							icon: icons.done,
							label: getLabel(published),
							detail: `${release.version}, already published`,
						},
					]
				: []),
			...(first
				? [
						{
							icon: icons.change,
							label: getLabel(unpublished),
							detail: `${release.version}, tagged ${getNpmTag(first.version, registry.get(first.name) ?? [])}`,
						},
					]
				: []),
		];
	});

const getGithubRows = (plans: ReleasePlan[]): Row[] =>
	plans.flatMap(({ release, commit, createRelease, createBranch }): Row[] => {
		const at = `at ${commit.slice(0, 7)}`;
		return [
			{
				icon: createRelease ? icons.change : icons.done,
				label: release.tag,
				detail: createRelease ? `release and tag ${at}` : "already released",
			},
			...(createBranch
				? [
						{
							icon: icons.change,
							label: getReleaseBranch(release.line),
							detail: `new branch ${at}`,
						},
					]
				: []),
		];
	});

const getNextSteps = (workspace: Workspace, plans: ReleasePlan[]): string[] => {
	const branch = getReleaseBranch(workspace.line);
	if (plans.every(({ release }) => release.type === "shared")) {
		return [
			`Carry on with the next minor on ${pc.cyan(MAIN_BRANCH)}`,
			`Fix ${workspace.line} on ${pc.cyan(branch)}`,
		];
	}

	const main = JSON.parse(
		run("git", ["show", `origin/${MAIN_BRANCH}:packages/core/package.json`]),
	) as PackageJson;
	if (main.version && getLine(main.version) !== workspace.line) {
		return [
			`Cherry-pick the fix into newer release branches and ${MAIN_BRANCH} if they need it`,
			`Don't merge ${branch} into ${MAIN_BRANCH}, which has moved past ${workspace.line}`,
		];
	}
	return [
		`Merge the fix back: ${pc.cyan(`git switch ${MAIN_BRANCH} && git merge ${branch}`)}`,
		`Push ${MAIN_BRANCH}`,
	];
};

/**
 * Puts the repository's versions on npm and GitHub. It skips what's already done, so it can run
 * again after a failure. It always asks first, as npm versions can't be taken back.
 */
const publish = async (options: { dryRun: boolean }) => {
	printTitle("Lucid release: publish", options.dryRun);

	const workspace = readWorkspace();
	const branch = run("git", ["branch", "--show-current"]);
	const head = run("git", ["rev-parse", "HEAD"]);
	run("git", ["fetch", "origin"]);

	const registry = await readRegistry(workspace.packages);
	const refs = new Set(
		run("git", ["ls-remote", "--heads", "--tags", "origin"])
			.split("\n")
			.flatMap((line) => line.split("\t")[1] ?? []),
	);
	const plans = planPublish({
		packages: workspace.packages,
		registry,
		refs,
		head,
	});

	if (plans.length === 0) {
		printMessage(
			icons.done,
			`Nothing to publish. npm and GitHub already have every version.\n`,
		);
		return;
	}

	const checks = getPublishChecks({ workspace, plans, branch, head });
	const notes = new Map(
		plans
			.filter((plan) => plan.createRelease)
			.map(({ release }) => [release.tag, writeReleaseNotes(release)]),
	);

	printChecks(checks);
	printSection("npm", getNpmRows(plans, registry));
	printSection("GitHub", getGithubRows(plans));
	if (notes.size > 0) {
		printSection("Release notes", [...notes.values()].map(getNotesRow));
	}

	if (options.dryRun) {
		printMessage(icons.idle, "Dry run. Nothing was published.\n");
		return;
	}
	if (checks.some((check) => !check.passed)) {
		printMessage(icons.failed, "Fix the failed checks and run this again.\n");
		process.exitCode = 1;
		return;
	}
	if (!process.stdin.isTTY) {
		throw new Error("Run this in a terminal, as it asks before publishing.");
	}

	console.log();
	const confirmed = await confirm({
		message: "Publish? npm versions can't be taken back.",
		default: false,
	});
	if (!confirmed) {
		printMessage(icons.idle, "Nothing was published.\n");
		return;
	}

	try {
		const unpublished = plans.flatMap((plan) => plan.unpublished);
		if (unpublished.length > 0) {
			printMessage(icons.next, "Building every package");
			buildPackages();
			printMessage(icons.next, "Publishing to npm\n");
			publishPackages(unpublished, registry);
			printMessage(
				icons.done,
				`Published ${unpublished.length === 1 ? "1 package" : `${unpublished.length} packages`} to npm`,
			);
		}

		for (const { release, commit, createBranch } of plans) {
			if (createBranch) {
				createReleaseBranch(release.line, commit);
				printMessage(
					icons.done,
					`Created ${getReleaseBranch(release.line)} on GitHub`,
				);
			}

			const description = notes.get(release.tag);
			if (description) {
				const url = createGithubRelease(release, {
					commit,
					notes: description.path,
				});
				printMessage(icons.done, `Released ${release.tag}  ${pc.dim(url)}`);
			}
		}
	} catch (error) {
		printMessage(
			icons.failed,
			error instanceof Error ? error.message : String(error),
		);
		printMessage(
			icons.next,
			"Fix the problem and run this again. It skips what's done.\n",
		);
		process.exitCode = 1;
		return;
	}

	tryRun("git", ["fetch", "--tags", "origin"]);
	printNext(getNextSteps(workspace, plans));
};

export default publish;
