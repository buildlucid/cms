import { stripVTControlCharacters } from "node:util";
import type { Logger, Plugin } from "vite";

const inspectorPortMessage = /Default inspector port \d+ not available/;
const filtered = new WeakSet<Logger>();

/** Leaves out Cloudflare's debugger port warning, which only means the debugger moved to another port. */
const inspectorPortLogsPlugin = (): Plugin => ({
	name: "lucid:cloudflare-inspector-port-logs",
	configResolved(config) {
		if (filtered.has(config.logger)) return;
		filtered.add(config.logger);

		const warn = config.logger.warn;
		config.logger.warn = (message, options) => {
			if (inspectorPortMessage.test(stripVTControlCharacters(message))) return;
			warn(message, options);
		};
	},
});

export default inspectorPortLogsPlugin;
