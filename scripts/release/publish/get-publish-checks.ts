import semver from "semver";
import buildReleaseNotes from "../changelog/build-release-notes.ts";
import getSection from "../changelog/get-section.ts";
import { GITHUB_NOTES_LIMIT, MAIN_BRANCH, UNRELEASED } from "../constants.ts";
import type { Check, Workspace } from "../types.ts";
import getReleaseBranch from "../utils/get-release-branch.ts";
import getShortName from "../utils/get-short-name.ts";
import tryRun from "../utils/try-run.ts";
import findProblems from "../workspace/find-problems.ts";
import type { ReleasePlan } from "./plan-publish.ts";

const listNames = (packages: { name: string }[]) =>
	packages.map((item) => getShortName(item.name)).join(", ");

/** Checks everything publishing relies on, so it stops before anything leaves the machine. */
const getPublishChecks = (props: {
	workspace: Workspace;
	plans: ReleasePlan[];
	branch: string;
	head: string;
}): Check[] => {
	const unpublished = props.plans.flatMap((plan) => plan.unpublished);
	const needsGithub = props.plans.some(
		(plan) => plan.createRelease || plan.createBranch,
	);

	const branches = new Set(
		props.plans.map(({ release }) =>
			release.type === "shared" ? MAIN_BRANCH : getReleaseBranch(release.line),
		),
	);
	const missing = unpublished.filter(
		(item) =>
			getSection(item.changelog.content, `v${item.version}`) === undefined,
	);
	const unreleased = unpublished.filter(
		(item) => getSection(item.changelog.content, UNRELEASED) !== undefined,
	);
	const prereleases = unpublished.filter((item) =>
		semver.prerelease(item.version),
	);
	const tooLong = props.plans.filter(
		({ release }) => buildReleaseNotes(release).length > GITHUB_NOTES_LIMIT,
	);

	const checks: Check[] = [
		...[...branches].map((branch) => ({
			label: `On ${branch}`,
			passed: props.branch === branch,
			hint: `You're on ${props.branch}. Run: git switch ${branch}`,
		})),
		{
			label: "Everything is committed",
			passed: tryRun("git", ["status", "--porcelain"]) === "",
			hint: "Commit or stash your changes",
		},
		{
			label: `Commit ${props.head.slice(0, 7)} is on GitHub`,
			passed:
				tryRun("git", [
					"merge-base",
					"--is-ancestor",
					props.head,
					`origin/${props.branch}`,
				]) !== undefined,
			hint: "Run: git push",
		},
		{
			label: "Versions and changelogs are consistent",
			passed: findProblems(props.workspace).length === 0,
			hint: "Run: npm run release:check",
		},
		{
			label: "Every new version has a changelog section",
			passed: missing.length === 0,
			hint: `Missing in ${listNames(missing)}. Run: npm run release:version`,
		},
		{
			label: `No "## ${UNRELEASED}" notes are left behind`,
			passed: unreleased.length === 0,
			hint: `Move them under the new version in ${listNames(unreleased)}`,
		},
	];

	if (prereleases.length > 0) {
		checks.push({
			label: "No pre-release versions",
			passed: false,
			hint: "This command can't publish versions such as 0.22.0-alpha.0",
		});
	}
	if (tooLong.length > 0) {
		checks.push({
			label: "Release notes fit on GitHub",
			passed: false,
			hint: `${tooLong.map(({ release }) => release.tag).join(", ")} is over ${GITHUB_NOTES_LIMIT.toLocaleString("en")} characters`,
		});
	}
	if (unpublished.length > 0) {
		const user = tryRun("npm", ["whoami"]);
		checks.push({
			label: user ? `Signed in to npm as ${user}` : "Signed in to npm",
			passed: user !== undefined,
			hint: "Run: npm login",
		});
	}
	if (needsGithub) {
		const installed = tryRun("gh", ["--version"]) !== undefined;
		checks.push({
			label: "Signed in to GitHub",
			passed: installed && tryRun("gh", ["auth", "status"]) !== undefined,
			hint: installed
				? "Run: gh auth login"
				: "Run: brew install gh && gh auth login",
		});
	}

	return checks;
};

export default getPublishChecks;
