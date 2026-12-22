import getReleaseBranch from "../utils/get-release-branch.ts";
import run from "../utils/run.ts";

/** Creates a minor's permanent branch on GitHub, without pushing. */
const createReleaseBranch = (line: string, commit: string) => {
	run("gh", [
		"api",
		"repos/{owner}/{repo}/git/refs",
		"--raw-field",
		`ref=refs/heads/${getReleaseBranch(line)}`,
		"--raw-field",
		`sha=${commit}`,
	]);
};

export default createReleaseBranch;
