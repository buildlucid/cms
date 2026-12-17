import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import defineDriver from "./define-driver.ts";
import type { DatabaseLocation } from "./types.ts";

/** Each database owns a local Cloudflare state directory, including its Durable Object namespace. */
const prepare = async (location: DatabaseLocation) => {
	await mkdir(location.directory, { recursive: true });
	const directory = await mkdtemp(
		path.join(location.directory, `${location.name}_`),
	);
	return {
		url: directory,
		destroy: () => rm(directory, { recursive: true, force: true }),
	};
};

/** Copy state only after the migration Worker has exited and closed SQLite. */
const durableSqliteDriver = defineDriver<{ directory: string }>({
	key: "durable-sqlite",
	capabilities: {},
	createTemplate: async (location) => {
		const database = await prepare(location);
		return {
			url: database.url,
			seal: async () => ({ directory: database.url }),
			discard: database.destroy,
		};
	},
	clone: async (state, location) => {
		const database = await prepare(location);
		try {
			await cp(state.directory, database.url, { recursive: true });
			return database;
		} catch (error) {
			await database.destroy();
			throw error;
		}
	},
	destroyTemplate: (state) =>
		rm(state.directory, { recursive: true, force: true }),
});

export default durableSqliteDriver;
