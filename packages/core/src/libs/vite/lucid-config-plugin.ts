import path from "node:path";
import { normalizePath, type Plugin, type PluginOption } from "vite";
import constants from "../../constants/constants.js";
import { getCorePackageRoot } from "../../utils/helpers/index.js";
import buildApp from "./build-app.js";
import listResolvedPaths from "./list-resolved-paths.js";
import type { LucidPluginProps, LucidViteApi } from "./types.js";

const coreDirectory = `${normalizePath(getCorePackageRoot())}/`;

/** Lucid's generated files and common database names excluded from watching and serving, alongside adapter files and plugin additions such as uploads. */
const lucidFiles = [
	`**/${constants.directories.lucid}/**`,
	"**/*.sqlite",
	"**/*.sqlite-*",
	"**/*.db",
	"**/*.db-*",
];
/** Vite's own `server.fs.deny` defaults. */
const viteDeniedFiles = [
	".env",
	".env.*",
	"*.{crt,pem,key,p12,pfx,cer,der}",
	".npmrc",
	".yarnrc.yml",
	"**/.git/**",
];

/** The name of the plugin whose `api` exposes the loaded project and task token to Lucid's CLI. */
const lucidConfigPluginName = "lucid:config";

/** Configures Lucid builds, client output and development/preview addresses without SPA fallback, while framework hosts receive only watch exclusions and filesystem deny rules. */
const lucidConfigPlugin = (
	props: LucidPluginProps &
		LucidViteApi & {
			listen?: { port?: number; hostname?: string };
		},
): Plugin<LucidViteApi> & { api: LucidViteApi } => ({
	name: lucidConfigPluginName,
	api: {
		project: props.project,
		token: props.token,
		ready: props.ready,
		deployedDatabase: props.deployedDatabase,
		startMessage: props.startMessage,
		devLinks: props.devLinks,
		tunnelUrl: props.tunnelUrl,
	},
	onLog(_level, log) {
		if (
			log.code === "INEFFECTIVE_DYNAMIC_IMPORT" &&
			log.id !== undefined &&
			normalizePath(log.id).startsWith(coreDirectory)
		) {
			return false;
		}
	},
	config: async (userConfig) => {
		const databaseFiles = (
			await props.project.config.db.localFiles(props.project.env)
		)
			.flatMap(listResolvedPaths)
			.flatMap((file) => [normalizePath(file), `${normalizePath(file)}-*`]);
		const ignored = [...lucidFiles, ...databaseFiles];
		const server = {
			// oxlint-disable-next-line lucid/comments -- Vite's merge replaces a null watch, which disables the watcher
			// Vite's merge replaces a `null` watch, which task servers set to turn the watcher off, so it's left alone.
			watch: userConfig.server?.watch === null ? undefined : { ignored },
			// oxlint-disable-next-line lucid/comments -- setting deny replaces Vite's defaults, a security guard
			// Vite serves project files before Lucid's routes and permissions, so Lucid's data stays out of reach.
			// Setting `deny` replaces Vite's defaults, so they're kept.
			fs: { deny: [...viteDeniedFiles, ...ignored] },
		};
		if (props.host) return { server };

		const port = props.listen?.port ?? constants.dev.defaultPort;
		const host = props.listen?.hostname;

		return {
			appType: "custom",
			publicDir: false,
			builder: {
				sharedConfigBuild: true,
				buildApp,
			},
			build: {
				chunkSizeWarningLimit: Number.POSITIVE_INFINITY,
				rolldownOptions: { checks: { bundlerTimings: false } },
			},
			server: {
				...server,
				fs: { ...server.fs, strict: "extended", allow: [] },
				port,
				host,
			},
			preview: { port, host },
			environments: {
				client: {
					build: {
						outDir: path.resolve(
							props.project.config.build.outDir,
							constants.directories.public,
						),
						assetsDir: constants.builtAssets.directory,
						emptyOutDir: true,
					},
				},
			},
		};
	},
});

/** Checks for the plugin `lucidConfigPlugin` returns, whose `api` holds the loaded project. */
export const isLucidConfigPlugin = (
	plugin: PluginOption,
): plugin is ReturnType<typeof lucidConfigPlugin> =>
	typeof plugin === "object" &&
	plugin !== null &&
	"name" in plugin &&
	plugin.name === lucidConfigPluginName;

export default lucidConfigPlugin;
