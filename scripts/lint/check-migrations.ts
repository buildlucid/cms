import { readdirSync } from "node:fs";
import path from "node:path";

const directory = "packages/core/src/libs/db/migrations";
const latest = 14;

const added = readdirSync(
	path.resolve(import.meta.dirname, "../..", directory),
).filter((file) => /^\d{8}-/.test(file) && Number(file.slice(0, 8)) > latest);

if (added.length > 0) {
	console.error(
		`Lucid is pre-release, so schema changes go into an existing core migration. Fold ${added.join(", ")} into one. Ask before adding a new migration.`,
	);
	process.exit(1);
}
