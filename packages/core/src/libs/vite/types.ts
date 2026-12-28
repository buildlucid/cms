import type {
	ConfigEnv,
	InlineConfig,
	PluginOption,
	ViteDevServer,
} from "vite";
import type { LoadConfigResult } from "../config/load-config-file.js";
import type { PrepareTranslationsResult } from "../i18n/prepare-translations.js";
import type {
	RuntimeAdapter,
	RuntimeArtifactCustom,
} from "../runtime/types.js";

/** Options for Lucid's Vite plugin. */
export type LucidViteOptions = {
	/** Path to `lucid.config.*`, defaulting to the nearest one at or above the working directory. */
	configPath?: string;
	/** Hosting framework, such as `astro`, that owns server plugins, settings, build order and Lucid routing including development `/__lucid/tasks/`, with Lucid serving the admin only during development. */
	host?: string;
	/** Purge the host's cached pages when their content changes. */
	hostPageCache?: boolean;
	/** Built admin HTML for hosts that build it themselves, read during the server build. */
	adminDocument?: () => string | undefined | Promise<string | undefined>;
	/** Host server build input identified by environment and input name, which runtimes can wrap with background work such as Lucid's job scheduler. */
	serverEntry?: { environment: string; input: string };
	/** Default host Worker module exporting a request handler, wrapped with Lucid's events unless the project supplies one through options such as `withLucid`'s `entrypoint`. */
	workerEntry?: string;
	/**
	 * Connects the runtime's bindings to their deployed resources, where the runtime supports it, for `--remote`. A
	 * command's task server may run built-in tasks in the deployment instead, where the runtime supports that.
	 */
	remote?: boolean;
	/** Enables `lucidcms dev --tunnel` on runtimes that provide `tunnelUrl`. */
	tunnel?: boolean;
	/** Builds only for previewing locally, as `lucidcms preview` does, so runtimes may add settings deploys must not have. */
	preview?: boolean;
	/** Vite mode for project env loading, such as `production` builds, defaulting to `production` when `NODE_ENV` is `production`, otherwise `development`. */
	mode?: string;
	/** Standalone Vite command. Omit for task servers and framework hosts. */
	command?: ConfigEnv["command"] | "preview";
	/** Whether to generate types, run plugin CLI `prepare` hooks and check compatibility during config resolution, defaulting to `true` and disabled for command task servers and build previews. */
	prepare?: boolean;
	/** Whether to compile the admin in this Vite app. Hosts building it separately and task servers can skip it. */
	admin?: boolean;
};

/** The project Lucid's Vite plugin loaded in Node, which runtime integrations configure Vite from. */
export type LucidViteProject<Adapter extends RuntimeAdapter = RuntimeAdapter> =
	Omit<LoadConfigResult, "adapter"> &
		PrepareTranslationsResult & {
			adapter: Adapter;
			/** Variables the project's `env` schema declares, for runtimes that declare them too, such as Cloudflare's secrets. */
			envVariables: Array<{ name: string; required: boolean }>;
			/** Runtime artifacts from the database adapter and plugins, limited to the types the runtime adapter declares. */
			artifacts: RuntimeArtifactCustom[];
		};

/** What Lucid's Vite plugin exposes through its `api`, for tools that drive Vite, such as Lucid's CLI. */
export type LucidViteApi = {
	project: LucidViteProject;
	/** Authenticates runtime task requests to this server, for tools that run Lucid's commands through it. */
	token: string;
	/** Resolves to the active server's startup migration result after any in-place restart. */
	ready: Promise<boolean>;
	/**
	 * Whether `--remote` connects the database adapter to the deployed database, which the server then only checks
	 * migrations for, leaving them to deploys and `lucidcms migrate --remote`.
	 */
	deployedDatabase: boolean;
	/** What Lucid's dev command shows while the server starts, from the runtime's Vite integration. */
	startMessage: string;
	/** Runtime links for the dev banner. */
	devLinks?: RuntimeViteIntegration["devLinks"];
	/** Reads the public URL of an open dev tunnel. */
	tunnelUrl?: RuntimeViteIntegration["tunnelUrl"];
};

/** What `lucid()` gives each of its plugins. */
export type LucidPluginProps = Pick<LucidViteApi, "project" | "token"> & {
	/** Hosting framework such as `astro`, or undefined when Lucid serves itself. */
	host?: string;
};

/** What a framework serving Lucid gives Lucid's CLI, from the module its package's `package.json` names under `lucid.host`. */
export type HostCliIntegration = {
	/** The framework's name in messages, such as `Astro`. */
	name: string;
	/** Its commands to use instead of Lucid's server commands, which don't run when it serves Lucid. */
	commands: { dev: string; build: string; preview: string };
	/** Its development Vite config, with Lucid's plugin, for the servers Lucid's commands run tasks through. */
	viteConfig: (props: {
		configPath: string;
		/** Set by `--remote`, which the host may not support. */
		remote?: boolean;
	}) => Promise<InlineConfig>;
};

/** A labeled link in the server-ready banner. */
export type ServerLink = { label: string; href: string };

/** Default runtime `vite` export that runs and builds entries importing `lucid:build`, while Lucid supplies admin/public files and `handleDevTask` handles development `LucidBuild.dev` tasks. */
export type RuntimeViteIntegration<
	Adapter extends RuntimeAdapter = RuntimeAdapter,
> = {
	/** Loads env for Node config evaluation when `getEnvVars` is unsuitable for Vite, matching runtime values for `mode`, such as `production` builds. */
	loadEnv?: (props: {
		adapter: Adapter;
		projectRoot: string;
		mode: string;
	}) => Promise<Record<string, unknown>>;
	/** Startup message shown by Lucid's dev command, such as `Starting the Worker`, defaulting to `Starting the server`. */
	startMessage?: string;
	/** Dev and preview address from adapter options, with the port defaulting to 6543. */
	listen?: (
		adapter: Adapter,
	) => { port?: number; hostname?: string } | undefined;
	/** Builds runtime links from the dev server URL. */
	devLinks?: (url: string) => ServerLink[];
	/** Reads the public URL after `plugins` opens a tunnel with the `tunnel` option. */
	tunnelUrl?: (server: ViteDevServer) => string | undefined;
	/** Plugins that run the server entry during development and build it for production. */
	plugins: (
		project: LucidViteProject<Adapter>,
		options: Pick<LucidViteOptions, "remote" | "preview" | "tunnel">,
	) => PluginOption[] | Promise<PluginOption[]>;
	/** Support for running inside a framework's server, declared with `defineConfig({ host })`. */
	hosted?: {
		/** Module exporting `createHostedLucid(build, options)`, which returns the runtime's `HostedLucid`. */
		module: string;
		/** Whether the runtime can cache the host's pages and purge them when content changes, for `hostPageCache`. */
		pageCache?: boolean;
		/** Runtime settings to embed in the host's server bundle. Never include secrets. */
		options?: (
			project: LucidViteProject<Adapter>,
			options: Pick<LucidViteOptions, "hostPageCache">,
		) => Record<string, boolean | number | string>;
		/** Plugins that add Lucid's background work, such as its job scheduler, around the host's server. */
		plugins: (
			project: LucidViteProject<Adapter>,
			options: Pick<LucidViteOptions, "serverEntry" | "workerEntry">,
		) => PluginOption[] | Promise<PluginOption[]>;
	};
};
