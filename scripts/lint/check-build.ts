import { existsSync } from "node:fs";
import path from "node:path";

const coreTypes = path.resolve(
	import.meta.dirname,
	"../../packages/core/dist/exports/index.d.mts",
);

if (!existsSync(coreTypes)) {
	console.error(
		"Type-aware lint reads core's built types, and they're missing. Run `npm run build` first.",
	);
	process.exit(1);
}
