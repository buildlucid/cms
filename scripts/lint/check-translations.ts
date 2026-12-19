import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { findBritishSpellings } from "./british-spellings.ts";

const root = path.resolve(import.meta.dirname, "../..");

const files = execFileSync(
	"git",
	["ls-files", "*translations/en.json", "*translations/en.*.json"],
	{ cwd: root, encoding: "utf8" },
)
	.split("\n")
	.filter(Boolean);

const problems = files.flatMap((file) => {
	const copy = JSON.parse(
		readFileSync(path.join(root, file), "utf8"),
	) as Record<string, string>;
	return Object.entries(copy).flatMap(([key, value]) =>
		findBritishSpellings(`${key} ${value}`).map(
			({ word, american }) =>
				`${file}: "${key}" uses "${word}". Write "${american}".`,
		),
	);
});

if (problems.length > 0) {
	console.error(
		`English copy must use American spelling.\n${problems.join("\n")}`,
	);
	process.exit(1);
}
