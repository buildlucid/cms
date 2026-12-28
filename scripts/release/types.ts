import type { DEPENDENCY_FIELDS } from "./constants.ts";

export type DependencyField = (typeof DEPENDENCY_FIELDS)[number];

export type PackageJson = {
	name?: string;
	version?: string;
	private?: boolean;
} & Partial<Record<DependencyField, Record<string, string>>>;

/** A `package.json` in the repository, with what is needed to write it back unchanged. */
export type Manifest = {
	/** Path from the repository root, such as `packages/core/package.json`. */
	path: string;
	/** True when the package shares core's major and minor. */
	versioned: boolean;
	json: PackageJson;
};

export type Changelog = {
	/** Path from the repository root, such as `packages/client/CHANGELOG.md`. */
	path: string;
	content: string;
};

/** A package that is published to npm. */
export type LucidPackage = {
	name: string;
	version: string;
	/** Path from the repository root, such as `packages/plugin-sharp`. */
	folder: string;
	/** Names of the Lucid packages it needs when installed. */
	dependsOn: string[];
	changelog: Changelog;
};

export type Workspace = {
	/** Core's version. */
	version: string;
	/** The major and minor every package shares, such as `0.22`. */
	line: string;
	manifests: Manifest[];
	/** The published packages, with core first and the rest by name. */
	packages: LucidPackage[];
	/** The version of every versioned package by name, including private ones. */
	versions: Map<string, string>;
};

/** The versions a release gives its packages. */
export type Bump = {
	/** `shared` moves every package to one version. `patch` moves only the chosen ones. */
	type: "shared" | "patch";
	/** New versions by package name. */
	versions: Map<string, string>;
};

/** One value in a `package.json` that a bump changes: its own version, or its range on another package. */
export type VersionChange = { path: string; to: string } & (
	| { field: "version" }
	| { field: DependencyField; dependency: string }
);

/** Packages that share a tag and a GitHub release. */
export type Release = {
	/** `shared` covers every package at X.Y.0. `patch` covers a single package. */
	type: "shared" | "patch";
	/** Such as `v0.22.0` or `@lucidcms/sharp@0.22.1`. */
	tag: string;
	version: string;
	/** The major and minor, such as `0.22`. */
	line: string;
	packages: LucidPackage[];
};

/** Something that must be true before a command changes anything. */
export type Check = {
	label: string;
	passed: boolean;
	/** How to fix it, shown when it fails. */
	hint?: string;
};
