import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { NOTES_FOLDER, ROOT } from "../constants.ts";
import type { Release } from "../types.ts";
import getShortName from "../utils/get-short-name.ts";
import buildReleaseNotes from "./build-release-notes.ts";

/**
 * Writes the description GitHub will get for a release, such as `notes/v0.22.0.md` or
 * `notes/sharp@0.22.1.md`.
 */
const writeReleaseNotes = (release: Release) => {
	const file = path.join(NOTES_FOLDER, `${getShortName(release.tag)}.md`);
	const notes = buildReleaseNotes(release);

	mkdirSync(path.join(ROOT, NOTES_FOLDER), { recursive: true });
	writeFileSync(path.join(ROOT, file), notes);

	return {
		/** Path from the repository root. */
		path: file,
		length: notes.length,
	};
};

export default writeReleaseNotes;
