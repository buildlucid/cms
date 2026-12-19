import path from "node:path";
import {
	benchmark,
	type Metric,
	measureRequests,
	runMeasured,
	runPool,
	type ServedCms,
} from "#harness/performance";
import { STORY_KEY } from "#shared/config/collections/story";
import {
	type ContentReader,
	createContentReader,
	createDocument,
	createStoryTargets,
	fullStory,
	publishDocument,
} from "#shared/helpers/documents";

const STORIES = 300;
const PUBLISHED = 50;
const REQUESTS = 40;
const SEED_CONCURRENCY = 4;
const WARMUP_REQUESTS = 10;

const DOCUMENTS = `/api/v1/documents/${STORY_KEY}`;
const UNCACHED = { "cache-control": "no-cache" };

type Prepared = {
	server: ServedCms;
	read: ContentReader;
	caches: boolean;
	ids: number[];
	story(title: string): ReturnType<typeof fullStory>;
	samples: number;
	destroy(): Promise<void>;
};

const measure = (
	options: Omit<Parameters<typeof measureRequests>[0], "requests">,
) => measureRequests({ ...options, requests: REQUESTS });

benchmark<Prepared>({
	id: "documents",
	warmups: 0,
	prepare: async (context) => {
		const database = await context.database();
		try {
			await runMeasured({
				command: "lucidcms",
				args: ["migrate", "--yes"],
				cwd: context.setup.directory,
				env: { ...context.env, HARNESS_DATABASE_URL: database.url },
				log: path.join(context.work, "documents-migrate.log"),
			});
			const server = await context.serve(database);

			try {
				const { admin } = server;
				const targets = await createStoryTargets(admin);
				const story = (title: string) =>
					fullStory({ title, ...targets, items: 10, heroes: 4 });

				const ids = await runPool(
					Array.from({ length: STORIES }, (_, index) => index),
					SEED_CONCURRENCY,
					(index) =>
						createDocument(
							admin,
							STORY_KEY,
							story(`Story ${String(index).padStart(4, "0")}`),
						),
				);
				await runPool(ids.slice(0, PUBLISHED), SEED_CONCURRENCY, (id) =>
					publishDocument(admin, STORY_KEY, id, "staging"),
				);

				const read = await createContentReader(admin, server.session, [
					STORY_KEY,
					"page",
				]);
				const cached = () =>
					read(`documents/${STORY_KEY}`, { version: "staging", perPage: 1 });
				await cached();
				for (const id of ids.slice(0, WARMUP_REQUESTS)) {
					await admin.request({
						path: `${DOCUMENTS}/${id}/latest`,
						query: { include: "bricks" },
					});
					await admin.request({
						path: `${DOCUMENTS}/latest`,
						query: { perPage: 50 },
					});
					await read(
						`documents/${STORY_KEY}/single`,
						{ version: "staging", "filter[id]": id, include: "bricks" },
						UNCACHED,
					);
				}

				return {
					server,
					read,
					caches: (await cached()).headers.get("x-cache") === "HIT",
					ids,
					story,
					samples: 0,
					destroy: database.destroy,
				};
			} catch (error) {
				await server.stop();
				throw error;
			}
		} catch (error) {
			await database.destroy();
			throw error;
		}
	},
	cleanup: async (prepared) => {
		await prepared.server.stop();
		await prepared.destroy();
	},
	sample: async (_context, prepared) => {
		const { admin } = prepared.server;
		const { ids, read } = prepared;
		const sample = prepared.samples++;
		const own = (request: number) => {
			const unpublished = ids.length - PUBLISHED;
			return ids[
				PUBLISHED + ((sample * REQUESTS + request) % unpublished)
			] as number;
		};
		const published = (request: number) => ids[request % PUBLISHED] as number;
		const content = (request: number, headers?: Record<string, string>) =>
			read(
				`documents/${STORY_KEY}/single`,
				{
					version: "staging",
					"filter[id]": published(request),
					include: "bricks",
				},
				headers,
			);

		const metrics: Record<string, Metric> = {
			...(await measure({
				key: "read.single",
				label: "Read a document",
				status: 200,
				send: (request) =>
					admin.request({
						path: `${DOCUMENTS}/${ids[request % ids.length]}/latest`,
						query: { include: "bricks" },
					}),
			})),
			...(await measure({
				key: "read.list",
				label: "List 50 documents",
				status: 200,
				send: (request) =>
					admin.request({
						path: `${DOCUMENTS}/latest`,
						query: {
							"filter[fields.number]": 42,
							sort: "-fields.title",
							perPage: 50,
							page: (request % 5) + 1,
						},
					}),
			})),
			...(await measure({
				key: "read.content",
				label: "Read a published document from the content API",
				status: 200,
				send: (request) => content(request, UNCACHED),
			})),
			...(await measure({
				key: "save",
				label: "Save a document",
				status: 200,
				send: (request) =>
					admin.request({
						method: "POST",
						path: `${DOCUMENTS}/${own(request)}`,
						body: prepared.story(`Saved ${sample}.${request}`),
					}),
			})),
			...(await measure({
				key: "publish",
				label: "Publish a document",
				status: 204,
				send: (request) =>
					admin.request({
						method: "POST",
						path: `${DOCUMENTS}/${own(request)}/publish`,
						body: { environment: "staging" },
					}),
			})),
			...(await measure({
				key: "create",
				label: "Create a document",
				status: 201,
				send: (request) =>
					admin.request({
						method: "POST",
						path: DOCUMENTS,
						body: prepared.story(`Created ${sample}.${request}`),
					}),
			})),
		};

		if (prepared.caches) {
			await content(0);
			Object.assign(
				metrics,
				await measure({
					key: "read.cached",
					label: "Read a published document from the content API cache",
					status: 200,
					send: () => content(0),
				}),
			);
		}

		return metrics;
	},
});
