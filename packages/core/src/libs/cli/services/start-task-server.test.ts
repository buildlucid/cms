import { expect, test, vi } from "vitest";
import { getRemoteTaskServer } from "../../vite/remote-task-server.js";
import startTaskServer from "./start-task-server.js";

vi.mock("../../config/get-config-path.js", () => ({
	default: () => "/project/lucid.config.ts",
}));
vi.mock("../spinner.js", () => ({ default: { start: vi.fn() } }));

const configure = vi.fn<() => void>();
vi.mock("../../vite/find-host-cli.js", () => ({
	default: () => ({
		name: "Astro",
		viteConfig: () => ({
			plugins: [
				{
					name: "lucid:config",
					api: { project: { adapter: { key: "cloudflare" } } },
					config: () => configure(),
				},
			],
		}),
	}),
}));

test("a host must confirm --remote for this project before a command can run", async () => {
	configure.mockImplementationOnce(() =>
		getRemoteTaskServer("/another/lucid.config.ts")?.confirm(),
	);
	await expect(startTaskServer({ remote: true })).rejects.toThrow(
		"didn't configure --remote for Astro",
	);

	configure.mockImplementationOnce(() =>
		getRemoteTaskServer("/project/lucid.config.ts")?.confirm(),
	);
	const server = await startTaskServer({ remote: true });
	await server.close();
	expect(getRemoteTaskServer("/project/lucid.config.ts")).toBeUndefined();
});
