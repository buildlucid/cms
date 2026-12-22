import type { LucidPackage, Release } from "../types.ts";
import getReleaseBranch from "../utils/get-release-branch.ts";
import getReleases from "./get-releases.ts";
import type { PublishedVersion } from "./read-registry.ts";

/** What's left to do for a release. */
export type ReleasePlan = {
	release: Release;
	/** Packages whose version isn't on npm. */
	unpublished: LucidPackage[];
	/** The commit to tag. */
	commit: string;
	createRelease: boolean;
	/** True when a minor or major has no release branch yet. */
	createBranch: boolean;
};

/**
 * Compares the repository's versions with npm and GitHub, and returns the releases that aren't
 * finished. Once a release is on npm, its tag goes on the commit npm has, not the current one.
 */
const planPublish = (props: {
	packages: LucidPackage[];
	registry: Map<string, PublishedVersion[]>;
	/** Branch and tag refs on GitHub, such as `refs/tags/v0.22.0`. */
	refs: Set<string>;
	/** The current commit. */
	head: string;
}): ReleasePlan[] =>
	getReleases(props.packages)
		.map((release) => {
			const published = release.packages.flatMap(
				(item) =>
					props.registry
						.get(item.name)
						?.find(({ version }) => version === item.version) ?? [],
			);
			const unpublished = release.packages.filter(
				(item) =>
					!props.registry
						.get(item.name)
						?.some(({ version }) => version === item.version),
			);
			const newest = published
				.toSorted((a, b) =>
					(b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
				)
				.at(0);

			return {
				release,
				unpublished,
				commit:
					unpublished.length > 0 ? props.head : (newest?.commit ?? props.head),
				createRelease: !props.refs.has(`refs/tags/${release.tag}`),
				createBranch:
					release.type === "shared" &&
					!props.refs.has(`refs/heads/${getReleaseBranch(release.line)}`),
			};
		})
		.filter(
			(plan) =>
				plan.unpublished.length > 0 || plan.createRelease || plan.createBranch,
		);

export default planPublish;
