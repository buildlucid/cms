import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../constants.ts";
import type { PackageJson, VersionChange } from "../types.ts";

/** Writes planned changes to their `package.json` files, keeping key order and tab indentation. */
const applyChanges = (changes: VersionChange[]) => {
	for (const [file, fileChanges] of Map.groupBy(
		changes,
		(change) => change.path,
	)) {
		const absolute = path.join(ROOT, file);
		const json = JSON.parse(readFileSync(absolute, "utf8")) as PackageJson;

		for (const change of fileChanges) {
			if (change.field === "version") {
				json.version = change.to;
				continue;
			}

			const dependencies = json[change.field];
			if (dependencies) dependencies[change.dependency] = change.to;
		}

		writeFileSync(absolute, `${JSON.stringify(json, null, "\t")}\n`);
	}
};

export default applyChanges;
