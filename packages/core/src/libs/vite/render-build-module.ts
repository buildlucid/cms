import { randomUUID } from "node:crypto";
import path from "node:path";
import { normalizePath } from "vite";
import type { LogLevel } from "../logger/types.js";
import type { ResourceFile } from "../resources/types.js";
import renderEmailTemplates from "./render-email-templates.js";
import type { LucidViteProject } from "./types.js";

const importPath = (file: string) => JSON.stringify(normalizePath(file));

/**
 * Renders `lucid:build` from the project's config and optional admin HTML, with a new build `id`
 * each time. Every build holds the project's migration and seed files for runtime tasks. During
 * development it adds the task route, runtime logs that honor `logLevel` and plugin module HMR
 * without server restarts, and for commands' task servers a `taskServer` mark, inline queues and no
 * agent runner.
 */
const renderBuildModule = (props: {
	project: LucidViteProject;
	/** The key of the framework serving Lucid, when it isn't Lucid's own server. */
	host?: string;
	/** Plugins' server modules, which reach their runtime code as `pluginModules`. */
	pluginModules: Array<{ key: string; module: string }>;
	/** The admin's HTML document, for servers that serve it themselves rather than as a static file. */
	adminHtml?: string;
	dev?: { token: string; logLevel?: LogLevel; taskServer?: boolean };
}) => {
	const { project, dev } = props;
	const json = JSON.stringify;

	const meta = [
		"emailTemplates",
		`migrationFiles: ${json(project.resources.files.migrations.map((file) => path.parse(file.path).name))}`,
		...(dev ? ['admin: "development"'] : []),
		...(props.host ? [`host: ${json(props.host)}`] : []),
	];
	const host = [
		"definition",
		`translationBundles: ${json(project.translationBundles)}`,
		`meta: { ${meta.join(", ")} }`,
		...(dev
			? [
					`logger: { transport: import.meta.hot ? createHotLogTransport(import.meta.hot) : undefined, level: ${json(dev.logLevel)} }`,
				]
			: []),
		...(dev?.taskServer
			? ["adapterOverrides: { queue: inlineQueueAdapter(), agentRunner: null }"]
			: []),
	];

	// Paths are relative to the project, so builds don't hold the machine's own. The bundler replaces the imports.
	const modules = (files: ResourceFile[]) =>
		`[${files
			.map(
				(file) =>
					`{ path: ${json(normalizePath(path.relative(project.projectRoot, file.path)))}, load: () => import(${importPath(file.path)}) }`,
			)
			.join(", ")}]`;

	const members = [
		`id: ${json(randomUUID())}`,
		`host: { ${host.join(", ")} }`,
		"pluginModules",
		`resources: { migrations: ${modules(project.resources.files.migrations)}, seeds: ${modules(project.resources.files.seeds)} }`,
	];
	if (dev) {
		members.push(
			`dev: { handleTask, token: ${json(dev.token)}${dev.taskServer ? ", taskServer: true" : ""} }`,
		);
	}

	if (props.adminHtml !== undefined) {
		members.push(`admin: { html: ${json(props.adminHtml)} }`);
	}

	const lines = [
		`import definition from ${importPath(project.configPath)};`,
		...(dev
			? [
					`import { createHotLogTransport, handleDevTask as handleTask${dev.taskServer ? ", inlineQueueAdapter" : ""} } from "@lucidcms/core/runtime";`,
				]
			: []),
		...props.pluginModules.map(
			({ module }, index) =>
				`import * as pluginModule${index} from ${json(module)};`,
		),
		"",
		renderEmailTemplates(project.emailTemplates),
		`const pluginModules = { ${props.pluginModules
			.map(({ key }, index) => `${json(key)}: pluginModule${index}`)
			.join(", ")} };`,
		"",
		`export default {\n\t${members.join(",\n\t")},\n};`,
	];
	if (dev && props.pluginModules.length > 0) {
		lines.push(
			"",
			"if (import.meta.hot) {",
			`\timport.meta.hot.accept(${json(props.pluginModules.map(({ module }) => module))}, (updated) => {`,
			`\t\tconst keys = ${json(props.pluginModules.map(({ key }) => key))};`,
			"\t\tupdated.forEach((module, index) => {",
			"\t\t\tif (module) pluginModules[keys[index]] = module;",
			"\t\t});",
			"\t});",
			"}",
		);
	}

	return `${lines.join("\n")}\n`;
};

export default renderBuildModule;
