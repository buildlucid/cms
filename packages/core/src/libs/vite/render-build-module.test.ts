import { expect, test } from "vitest";
import renderBuildModule from "./render-build-module.js";
import type { LucidViteProject } from "./types.js";

const root = "/home/someone/site";
// Only what the build module reads from the loaded project.
const project = {
	projectRoot: root,
	configPath: `${root}/lucid.config.ts`,
	translationBundles: {},
	emailTemplates: {},
	resources: {
		files: {
			migrations: [
				{
					path: `${root}/migrations/1751400000000-example.ts`,
					name: "1751400000000-example.ts",
				},
			],
			seeds: [{ path: `${root}/seeds/pages.ts`, name: "pages.ts" }],
		},
	},
} as unknown as LucidViteProject;

test("a production build carries the project's migrations and seeds without the machine's paths or the task registry", () => {
	const source = renderBuildModule({ project, pluginModules: [] });
	const resources = source.match(/resources: (.*)/)?.[1];

	expect(resources).toBe(
		`{ migrations: [{ path: "migrations/1751400000000-example.ts", load: () => import("${root}/migrations/1751400000000-example.ts") }], seeds: [{ path: "seeds/pages.ts", load: () => import("${root}/seeds/pages.ts") }] },`,
	);
	// Only imports name the files, which the bundler replaces.
	expect(source.replaceAll(/(import\(|from )"[^"]+"/g, "")).not.toContain(root);
	expect(source).not.toMatch(/\bdev:|@lucidcms\/core\/runtime|tasks\/index/);
});

test("each render gives the build a new ID", () => {
	const id = (source: string) => source.match(/\bid: "([^"]+)"/)?.[1];
	const first = id(renderBuildModule({ project, pluginModules: [] }));
	const second = id(renderBuildModule({ project, pluginModules: [] }));

	expect(first).toMatch(/^[0-9a-f-]{36}$/);
	expect(second).not.toBe(first);
});
