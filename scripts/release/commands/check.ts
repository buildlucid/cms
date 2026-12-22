import { icons, printMessage, printSection } from "../utils/ui.ts";
import findProblems from "../workspace/find-problems.ts";
import readWorkspace from "../workspace/read-workspace.ts";

/** Fails when packages don't share a minor, or their ranges or changelogs would break a release. */
const check = () => {
	const workspace = readWorkspace();
	const problems = findProblems(workspace);

	if (problems.length === 0) {
		printMessage(
			icons.done,
			`${workspace.versions.size} packages are in line on ${workspace.line}.\n`,
		);
		return;
	}

	printSection(
		"Release problems",
		problems.map((problem) => ({ icon: icons.failed, label: problem })),
	);
	console.log();
	process.exitCode = 1;
};

export default check;
