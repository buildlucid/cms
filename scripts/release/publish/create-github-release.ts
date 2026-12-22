import type { Release } from "../types.ts";
import run from "../utils/run.ts";

/** Creates a GitHub release, and its tag on the given commit. Returns the release's URL. */
const createGithubRelease = (
	release: Release,
	options: {
		commit: string;
		/** Path to the description, from the repository root. */
		notes: string;
	},
): string =>
	run("gh", [
		"release",
		"create",
		release.tag,
		`--target=${options.commit}`,
		`--title=${release.tag}`,
		`--notes-file=${options.notes}`,
		`--latest=${release.type === "shared"}`,
	]);

export default createGithubRelease;
