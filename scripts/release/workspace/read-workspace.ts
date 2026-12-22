import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
	DEPENDENT_FOLDERS,
	LEAD_CHANGELOG,
	LEAD_PACKAGE,
	ROOT,
	VERSIONED_FOLDERS,
} from "../constants.ts";
import type { Changelog, Manifest, PackageJson, Workspace } from "../types.ts";
import createWorkspace from "./create-workspace.ts";

const readManifests = (folder: string, versioned: boolean): Manifest[] =>
	readdirSync(path.join(ROOT, folder), { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => path.join(folder, entry.name, "package.json"))
		.filter((file) => existsSync(path.join(ROOT, file)))
		.map((file) => ({
			path: file,
			versioned,
			json: JSON.parse(
				readFileSync(path.join(ROOT, file), "utf8"),
			) as PackageJson,
		}));

const readChangelog = (name: string, folder: string): Changelog => {
	const file =
		name === LEAD_PACKAGE ? LEAD_CHANGELOG : path.join(folder, "CHANGELOG.md");
	const absolute = path.join(ROOT, file);
	if (!existsSync(absolute)) {
		throw new Error(`${name} has no changelog. Add ${file}.`);
	}

	return { path: file, content: readFileSync(absolute, "utf8") };
};

/** Reads every `package.json` and changelog a release touches. */
const readWorkspace = (): Workspace =>
	createWorkspace(
		[
			...VERSIONED_FOLDERS.flatMap((folder) => readManifests(folder, true)),
			...DEPENDENT_FOLDERS.flatMap((folder) => readManifests(folder, false)),
		],
		readChangelog,
	);

export default readWorkspace;
