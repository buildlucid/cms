import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");

/** The package whose major and minor every other package shares. */
export const LEAD_PACKAGE = "@lucidcms/core";

/** Core's changelog. Every other package keeps its own in its folder. */
export const LEAD_CHANGELOG = "CHANGELOG.md";

export const PACKAGE_SCOPE = "@lucidcms/";

/** Workspace folders whose packages share a major and minor. */
export const VERSIONED_FOLDERS = ["packages"];

/** Folders that only depend on Lucid packages. Their own versions are left alone. */
export const DEPENDENT_FOLDERS = ["apps", "templates"];

export const DEPENDENCY_FIELDS = [
	"dependencies",
	"devDependencies",
	"peerDependencies",
	"optionalDependencies",
] as const;

/** A range the workspace resolves by itself, which playgrounds use. It is never rewritten. */
export const ANY_VERSION = "*";

/** The branch minors and majors are released from. */
export const MAIN_BRANCH = "master";

/** The changelog section for work that hasn't been given a version yet. */
export const UNRELEASED = "Unreleased";

/** Written for packages that only move to keep the shared version. */
export const NO_CHANGES_NOTE =
	"> No changes. Released to keep this package's version in line with the other Lucid packages.";

/** Where release notes are written for review. Git ignores it. */
export const NOTES_FOLDER = "scripts/release/notes";

/** The longest description GitHub accepts for a release. */
export const GITHUB_NOTES_LIMIT = 125_000;
