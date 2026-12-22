import { NO_CHANGES_NOTE } from "../constants.ts";
import type { Release } from "../types.ts";
import getSection from "./get-section.ts";

/**
 * Builds a GitHub release's description from its packages' changelogs. A shared release has a
 * heading per package and leaves out packages without changes.
 */
const buildReleaseNotes = (release: Release): string => {
	const sections = release.packages.flatMap((item) => {
		const notes = getSection(item.changelog.content, `v${item.version}`);
		return notes && notes !== NO_CHANGES_NOTE
			? [{ name: item.name, notes }]
			: [];
	});

	return sections
		.map(({ name, notes }) =>
			release.type === "shared" ? `## \`${name}\`\n\n${notes}\n` : `${notes}\n`,
		)
		.join("\n");
};

export default buildReleaseNotes;
