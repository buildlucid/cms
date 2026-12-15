import path from "node:path";
import { createServer } from "vite";
import { expect, onTestFinished, test, vi } from "vitest";
import createResourceWatchPlugin from "./watch.js";

const configPath = path.resolve("lucid.config.ts");
const email = path.resolve("emails/welcome.kiln");
const logo = path.resolve("public/logo.svg");
const dependency = path.resolve("public/theme.json");

/** Astro listens for changes to the config while Vite receives the underlying watcher events. */
const watch = async (migrated = true, failRestart = false) => {
	let started = false;
	const plugin = createResourceWatchPlugin({
		project: {
			configPath,
			configDependencies: [dependency],
			resources: {
				files: {
					emails: [{ path: email, name: "welcome.kiln" }],
					public: [
						{ path: logo, name: "logo.svg" },
						{ path: dependency, name: "theme.json" },
						{ path: email, name: "welcome.kiln" },
					],
					migrations: [],
					seeds: [],
					translations: [],
				},
				watch: [
					path.resolve("emails"),
					path.resolve("public"),
					logo,
					dependency,
					email,
				],
			},
		},
		ready: Promise.resolve(migrated),
	});
	const server = await createServer({
		configFile: false,
		envDir: false,
		logLevel: "silent",
		plugins: [
			plugin,
			{
				name: "test:replacement",
				configureServer() {
					if (started && failRestart) throw new Error("Invalid replacement");
					started = true;
				},
			},
		],
		optimizeDeps: { noDiscovery: true },
		server: { middlewareMode: true, ws: false, watch: { ignored: () => true } },
	});
	onTestFinished(() => server.close());
	const restart = vi.fn();
	server.watcher.on("change", restart);
	return {
		watcher: server.watcher,
		restart,
		reload: vi.spyOn(server.environments.client.hot, "send"),
		server,
	};
};

test("forwards resource changes only from the active Vite watcher across restarts", async () => {
	const { watcher, restart, server } = await watch();
	watcher.emit("all", "add", path.resolve("emails/nested/new.kiln"));
	watcher.emit("all", "unlink", logo);
	expect(restart).toHaveBeenCalledTimes(2);
	expect(restart).toHaveBeenCalledWith(configPath);
	restart.mockClear();
	watcher.emit("all", "change", configPath);
	watcher.emit("all", "add", path.resolve("emails-other/unrelated.kiln"));
	expect(restart).not.toHaveBeenCalled();
	await server.restart();
	watcher.emit("all", "add", path.resolve("emails/another.kiln"));
	expect(restart).not.toHaveBeenCalled();
	server.watcher.on("change", restart);
	server.watcher.emit("all", "change", email);
	expect(restart).toHaveBeenCalledOnce();
});

test("keeps watching the running project if the replacement fails to start", async () => {
	const { server, watcher, restart } = await watch(true, true);
	await server.restart();
	expect(server.watcher).toBe(watcher);
	watcher.emit("all", "change", email);
	expect(restart).toHaveBeenCalledWith(configPath);
});

test("only reloads the page for a public file that isn't another build input", async () => {
	const { watcher, restart, reload } = await watch();
	watcher.emit("all", "change", logo);
	expect(reload).toHaveBeenCalledWith({ type: "full-reload" });
	expect(restart).not.toHaveBeenCalled();
	watcher.emit("all", "change", email);
	watcher.emit("all", "change", dependency);
	expect(restart).toHaveBeenCalledTimes(2);
	expect(reload).toHaveBeenCalledTimes(1);
});

test("a public file save still retries failed startup migrations", async () => {
	const { watcher, restart, reload } = await watch(false);
	watcher.emit("all", "change", logo);
	expect(restart).toHaveBeenCalledWith(configPath);
	expect(reload).not.toHaveBeenCalled();
});
