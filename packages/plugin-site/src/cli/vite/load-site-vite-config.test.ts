// @vitest-environment node

import {
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { findPackageJSON } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createBuilder, createServer, normalizePath } from "vite";
import { expect, test } from "vitest";
import getSiteVitePluginApi from "./get-site-vite-plugin-api.js";
import loadSiteViteConfig from "./load-site-vite-config.js";
import siteVitePlugins from "./site-vite-plugins.js";

const dev = { command: "serve", mode: "development" } as const;

test("compiles Tailwind from Kiln templates on edits and emits the stylesheet in the site manifest", async () => {
	const root = await realpath(
		await mkdtemp(path.join(tmpdir(), "lucid-site-")),
	);
	const site = path.join(root, "web");
	const page = path.join(site, "pages/index.kiln");
	const template = '{{ vite("styles.css") }}<p class="p-[37px]">Hello</p>';
	try {
		await mkdir(path.dirname(page), { recursive: true });
		await mkdir(path.join(root, "node_modules/@tailwindcss"), {
			recursive: true,
		});
		for (const dependency of ["tailwindcss", "@tailwindcss/vite"]) {
			const file = findPackageJSON(dependency, import.meta.url);
			if (!file) throw new Error(`Missing ${dependency}`);
			await symlink(
				path.dirname(file),
				path.join(root, "node_modules", dependency),
				"dir",
			);
		}
		await writeFile(page, template);
		await writeFile(
			path.join(site, "styles.css"),
			'@import "tailwindcss" source("./");',
		);
		await writeFile(
			path.join(site, "vite.config.mts"),
			'import tailwind from "@tailwindcss/vite"; export default { plugins: [tailwind()] };',
		);
		await writeFile(path.join(root, "other.html"), '<p class="p-[74px]"></p>');
		const plugins = () =>
			siteVitePlugins({
				root: site,
				ui: null,
				runtime: "node",
				publicFiles: [],
			});
		const server = await createServer({
			root,
			configFile: false,
			logLevel: "silent",
			plugins: [...plugins(), ...(await loadSiteViteConfig(site, dev)).plugins],
			server: {
				middlewareMode: true,
				ws: false,
				fs: { strict: "extended", allow: [] },
			},
		});
		try {
			const css = async () =>
				(
					await server.environments.client.transformRequest(
						"/web/styles.css?direct",
					)
				)?.code;
			expect(await css()).toContain("37px");
			await writeFile(page, template.replace("37px", "41px"));
			await expect.poll(css).toContain("41px");
		} finally {
			await server.close();
		}

		const build = await loadSiteViteConfig(site, {
			command: "build",
			mode: "production",
		});
		const builder = await createBuilder({
			root,
			configFile: false,
			logLevel: "silent",
			builder: { sharedConfigBuild: true },
			plugins: [...plugins(), ...build.plugins],
		});
		const client = builder.environments.client;
		if (!client) throw new Error("Expected a client build.");
		await builder.build(client);
		const data = getSiteVitePluginApi(builder.config)?.clientBuild();
		const file = data?.manifest["web/styles.css"]?.file;
		if (!file) throw new Error("Expected a stylesheet in the site manifest.");
		const css = await readFile(path.join(root, "dist", file), "utf8");
		expect(css).toContain("41px");
		expect(css).not.toContain("74px");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("tracks config imports and applies filtered transforms only to site files in the client", async () => {
	const root = await realpath(
		await mkdtemp(path.join(tmpdir(), "lucid-site-")),
	);
	const site = path.join(root, "site");
	const config = path.join(site, "vite.config.ts");
	const dependency = path.join(root, "shared.ts");
	try {
		await mkdir(site);
		await writeFile(
			path.join(root, "vite.config.ts"),
			'throw new Error("Wrong config");',
		);
		const empty = await loadSiteViteConfig(site, dev);
		expect(empty.plugins).toEqual([]);
		expect(empty.configDependencies).toContain(config);
		await writeFile(dependency, 'export const label = "site";');
		await writeFile(
			config,
			`
import { label } from "../shared";
export default async ({ command, mode }) => ({
	define: { "import.meta.env.SITE": JSON.stringify([label, command, mode]) },
	resolve: { alias: { "@site": __dirname } },
	assetsInclude: ["**/*.sample"],
	css: { preprocessorOptions: { scss: { additionalData: "$site: true;" } } },
	plugins: [false, Promise.resolve([{
		name: "site:example",
		applyToEnvironment: async () => true,
		configEnvironment: () => ({ define: { __CLIENT__: "true" } }),
		transform: {
			filter: { id: /entry\\.js$/ },
			handler: () => 'export default "compiled"'
		}
	}, {
		name: "site:environment",
		applyToEnvironment: () => ({
			name: "site:label",
			transform: (source) => source.replace("compiled", "site label")
		})
	}])]
});`,
		);
		for (const file of ["site/entry.js", "site/other.js"]) {
			await writeFile(
				path.join(root, file),
				'export default "original" + import.meta.env.SITE;',
			);
		}
		await writeFile(
			path.join(root, "entry.js"),
			'export default "compiled elsewhere";',
		);
		const loaded = await loadSiteViteConfig(site, dev);
		expect(loaded.configDependencies).toEqual(
			expect.arrayContaining([config, dependency]),
		);
		const server = await createServer({
			root,
			configFile: false,
			logLevel: "silent",
			plugins: loaded.plugins,
			server: { middlewareMode: true, ws: false },
		});
		try {
			const { client, ssr } = server.environments;
			expect(client.config.define?.__CLIENT__).toBe("true");
			expect(ssr.config.define?.__CLIENT__).toBeUndefined();
			const resolved = await client.pluginContainer.resolveId("@site/entry.js");
			expect(resolved?.id).toBe(normalizePath(path.join(site, "entry.js")));
			expect(server.config.assetsInclude("data.sample")).toBe(true);
			expect(server.config.css.preprocessorOptions?.scss?.additionalData).toBe(
				"$site: true;",
			);
			expect((await client.transformRequest("/site/entry.js"))?.code).toContain(
				"site label",
			);
			const other = await client.transformRequest("/site/other.js");
			expect(other?.code).toContain("original");
			expect(other?.code).toContain('["site","serve","development"]');
			expect((await client.transformRequest("/entry.js"))?.code).toContain(
				"compiled elsewhere",
			);
			expect((await ssr.transformRequest("/site/entry.js"))?.code).toContain(
				"original",
			);
		} finally {
			await server.close();
		}
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("reports unsupported build and nested settings with the config path", async () => {
	const root = await mkdtemp(path.join(tmpdir(), "lucid-site-"));
	try {
		await writeFile(
			path.join(root, "vite.config.js"),
			'export default { build: { outDir: "." }, resolve: { dedupe: [] }, css: { modules: false } };',
		);
		await expect(loadSiteViteConfig(root, dev)).rejects.toThrow(
			/vite.config.js.*build, resolve.dedupe, css.modules/,
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
