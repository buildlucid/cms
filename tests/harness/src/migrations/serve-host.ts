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
const server = await serveFetch(host.transport, { base: host.url });
console.log(
	JSON.stringify({ port: server.port, setupLink: await host.setupLink() }),
);

const shutdown = async () => {
	await server.close();
	await host.close();
	process.exit(0);
};

process.once("SIGTERM", () => {
	void shutdown();
});
