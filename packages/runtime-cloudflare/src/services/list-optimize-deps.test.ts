import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { LucidViteProject } from "@lucidcms/core/vite";
import { onTestFinished, expect, test } from "vitest";
import listOptimizeDeps from "./list-optimize-deps.js";

test("bundles installed modules up front and leaves linked ones as source", () => {
	const root = realpathSync(mkdtempSync(path.join(tmpdir(), "lucid-deps-")));
	onTestFinished(() => rmSync(root, { recursive: true, force: true }));
	const addPackage = (directory: string) => {
		mkdirSync(directory, { recursive: true });
		writeFileSync(path.join(directory, "index.js"), "");
	};
	const modules = path.join(root, "app/node_modules");
	addPackage(path.join(modules, "installed"));
	addPackage(path.join(root, "packages/linked"));
	symlinkSync(path.join(root, "packages/linked"), path.join(modules, "linked"));
	const configPath = path.join(root, "app/lucid.config.ts");

	const deps = listOptimizeDeps(
		{
			configPath,
			resources: { files: { migrations: [{ path: "/first.ts" }], seeds: [] } },
		} as unknown as LucidViteProject,
		["installed", "linked"],
	);

	expect(deps).toEqual({
		entries: [
			configPath,
			"/first.ts",
			path.join(modules, "installed/index.js"),
			path.join(root, "packages/linked/index.js"),
		],
		include: ["installed"],
	});
});
