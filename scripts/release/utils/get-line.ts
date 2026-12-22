import semver from "semver";

/** Returns the major and minor of a version, such as `0.22` for `0.22.1`. */
const getLine = (version: string): string =>
	`${semver.major(version)}.${semver.minor(version)}`;

export default getLine;
