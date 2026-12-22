import { createLogger, createServer } from "vite";
import { expect, test, vi } from "vitest";
import workerModulesPlugin from "./worker-modules-plugin.js";

test("Vite loads a Worker's wasm import early without an error, but still reports missing files", async () => {
	const logger = createLogger();
	const error = vi.spyOn(logger, "error").mockImplementation(() => {});
	const server = await createServer({
		configFile: false,
		customLogger: logger,
		appType: "custom",
		server: { middlewareMode: true, ws: false },
		plugins: [workerModulesPlugin()],
	});

	try {
		const { ssr } = server.environments;
		await ssr.warmupRequest(
			"__CLOUDFLARE_MODULE__CompiledWasm__/lexer.wasm__CLOUDFLARE_MODULE__",
		);
		expect(error).not.toHaveBeenCalled();

		await ssr.warmupRequest("/missing.js");
		expect(error).toHaveBeenCalledTimes(1);
	} finally {
		await server.close();
	}
});
