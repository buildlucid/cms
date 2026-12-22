import getSection from "../changelog/get-section.ts";
import { LEAD_PACKAGE, MAIN_BRANCH, UNRELEASED } from "../constants.ts";
import readRegistry from "../publish/read-registry.ts";
import type { Bump, Check, Workspace } from "../types.ts";
import getReleaseBranch from "../utils/get-release-branch.ts";
import getShortName from "../utils/get-short-name.ts";
import tryRun from "../utils/try-run.ts";

/** Checks that a bump runs on the right branch and can't skip a version or lose a patch. */
const getVersionChecks = async (
	workspace: Workspace,
	bump: Bump,
	branch: string,
): Promise<Check[]> => {
	const releaseBranch = getReleaseBranch(workspace.line);
	const expectedBranch = bump.type === "shared" ? MAIN_BRANCH : releaseBranch;

	const current = workspace.packages.filter((item) =>
		bump.type === "shared"
			? item.name === LEAD_PACKAGE
			: bump.versions.has(item.name),
	);
	const registry = await readRegistry(current);
	const unpublished = current.filter(
		(item) =>
			!registry.get(item.name)?.some(({ version }) => version === item.version),
	);

	const checks: Check[] = [
		{
			label: `On ${expectedBranch}`,
			passed: branch === expectedBranch,
			hint: `You're on ${branch}. Run: git switch ${expectedBranch}`,
		},
		{
			label: "The last version is on npm",
			passed: unpublished.length === 0,
			hint: `${unpublished.map((item) => `${getShortName(item.name)} ${item.version}`).join(", ")} isn't. Run: npm run release:publish`,
		},
	];

	if (bump.type === "patch") {
		const withoutNotes = current.filter(
			(item) => !getSection(item.changelog.content, UNRELEASED),
		);
		checks.push({
			label: "Every patch has release notes",
			passed: withoutNotes.length === 0,
			hint: `Add "## ${UNRELEASED}" to the changelog for ${withoutNotes.map((item) => getShortName(item.name)).join(", ")}`,
		});
		return checks;
	}

	const remoteBranch = `origin/${releaseBranch}`;
	if (tryRun("git", ["rev-parse", "--verify", remoteBranch])) {
		checks.push({
			label: `Patches on ${releaseBranch} are merged`,
			passed:
				tryRun("git", ["merge-base", "--is-ancestor", remoteBranch, "HEAD"]) !==
				undefined,
			hint: `Run: git merge ${remoteBranch}`,
		});
	}

	return checks;
};

export default getVersionChecks;
