import { NO_CHANGES_NOTE, UNRELEASED } from "../constants.ts";
import getSection from "./get-section.ts";

const unreleasedHeading = new RegExp(`^## ${UNRELEASED}[ \\t]*$`, "m");
const emptyUnreleasedSection = new RegExp(`^## ${UNRELEASED}\\s*`, "m");

/**
 * Gives a changelog's unreleased section its version. Without unreleased notes, adds a section
 * saying the package has no changes.
 */
const stampChangelog = (content: string, version: string): string => {
	const heading = `## v${version}`;
	if (getSection(content, UNRELEASED)) {
		return content.replace(unreleasedHeading, heading);
	}

	const rest = content.replace(emptyUnreleasedSection, "");
	const firstSection = rest.search(/^## /m);
	const position = firstSection === -1 ? rest.length : firstSection;
	const before = rest.slice(0, position).trimEnd();
	const after = rest.slice(position);

	return `${before}\n\n${heading}\n\n${NO_CHANGES_NOTE}\n${after && `\n${after}`}`;
};

export default stampChangelog;
