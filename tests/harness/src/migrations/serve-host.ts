/**
 * Serves a CMS on a free local port and prints its port and setup link as JSON when ready, as a
 * server prints its link when it starts. Migration tests use separate processes to isolate server
 * state.
 *
 * Usage: node serve-host.ts <configPath> <databaseUrl> <env as JSON>
 */
import bootHost, { type HostEnv } from "../targets/boot-host.ts";
import serveFetch from "../utils/serve-fetch.ts";

const [configPath, databaseUrl, env] = process.argv.slice(2);
if (!configPath || !databaseUrl || !env) {
	throw new Error("Usage: serve-host.ts <configPath> <databaseUrl> <env>");
}

const host = await bootHost({
	configPath,
	databaseUrl,
	env: JSON.parse(env) as HostEnv,
});
//* requests keep the address the CMS believes it is served from, as they do in host mode
const server = await serveFetch(host.transport, { base: host.url });
console.log(
	JSON.stringify({ port: server.port, setupLink: await host.setupLink() }),
);

process.once("SIGTERM", async () => {
	await server.close();
	await host.close();
	process.exit(0);
});
