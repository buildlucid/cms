import path from "node:path";
import { expect, test, vi } from "vitest";
import loadConfigFile from "../config/load-config-file.js";
import collectRuntimeArtifacts from "./collect-runtime-artifacts.js";

test("collects supported requirements in declaration order and fails if a hook throws", async () => {
	const loaded = await loadConfigFile({
		path: path.resolve(__dirname, "../config/mock-config/lucid.config.ts"),
	});
	const binding = { type: "binding", custom: "work" };
	const handler = { type: "handler", custom: "work" };
	const runtime = vi.fn(() => ({
		artifacts: [binding, { type: "other", custom: null }, handler],
	}));
	const project = {
		...loaded,
		adapter: { ...loaded.adapter, artifactTypes: ["binding", "handler"] },
		config: {
			...loaded.config,
			plugins: [{ key: "jobs", hooks: { runtime } }],
		},
	};
	await expect(collectRuntimeArtifacts(project)).resolves.toEqual([
		binding,
		handler,
	]);
	expect(runtime).toHaveBeenCalledOnce();
	runtime.mockImplementationOnce(() => {
		throw new Error("missing handler");
	});
	await expect(collectRuntimeArtifacts(project)).rejects.toThrow(
		"Runtime hook failed for the jobs plugin",
	);
});
