import { randomUUID } from "node:crypto";
import { afterAll, assert, beforeAll, expect, test, vi } from "vitest";
import { createTranslationStore } from "../../libs/i18n/index.js";
import createToolkit from "../../libs/toolkit/create-toolkit.js";
import createServiceContext from "../../utils/services/create-service-context.js";
import type { ServiceContext } from "../../utils/services/types.js";
import createMemoryStorage from "../../utils/test-helpers/create-memory-storage.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import deleteExpiredRemovedFiles from "../maintenance/tasks/delete-expired-removed-files.js";
import updateSingle from "./update-single.js";

const png = Uint8Array.from(
	atob(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
	),
	(character) => character.charCodeAt(0),
);
const DAY = 24 * 60 * 60 * 1000;
const actor = { type: "system" } as const;

const fixture = getTestConfig();
const storage = createMemoryStorage();

let context: ServiceContext;

beforeAll(async () => {
	await fixture.migrate();
	context = createServiceContext({
		config: await fixture.getConfig(),
		database: await fixture.getDatabase(),
		mediaStorage: [storage],
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
	});
});
afterAll(async () => {
	vi.useRealTimers();
	await fixture.destroy();
});

const withRetention = (removedFiles: number): ServiceContext => ({
	...context,
	config: {
		...context.config,
		retention: { ...context.config.retention, removedFiles },
	},
});
const upload = async () => {
	const uploaded = await createToolkit(context).media.uploadFile({
		file: { fileName: "photo.png", mimeType: "image/png", body: png },
		actor,
	});
	assert(uploaded.data, JSON.stringify(uploaded.error));
	return uploaded.data.id;
};
const currentKey = async (id: number) => {
	const media = await context.db.kysely
		.selectFrom("lucid_media")
		.select("key")
		.where("id", "=", id)
		.executeTakeFirstOrThrow();
	return media.key;
};
const isStored = async (key: string) =>
	(await storage.getMeta(context, { key })).error === undefined;
const isHeld = async (key: string) =>
	(await context.db.kysely
		.selectFrom("lucid_media_removed_files")
		.select("key")
		.where("key", "=", key)
		.executeTakeFirst()) !== undefined;
const cleanUpAfter = async (days: number) => {
	vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + days * DAY });
	const cleaned = await deleteExpiredRemovedFiles(context);
	vi.useRealTimers();
	expect(cleaned.error).toBeUndefined();
};
const crop = async (id: number) => {
	const key = randomUUID();
	await storage.upload(context, { key, body: png } as never);
	await context.db.kysely
		.insertInto("lucid_media_awaiting_sync")
		.values({
			key,
			adapter_key: storage.key,
			public: false,
			timestamp: new Date().toISOString(),
		})
		.execute();
	const updated = await updateSingle(context, {
		id,
		crop: {
			key,
			fileName: "crop.png",
			width: 1,
			height: 1,
			state: {
				x: 0,
				y: 0,
				width: 1,
				height: 1,
				rotation: 0,
				skewX: 0,
				skewY: 0,
			},
		},
		actor: { type: "internal" },
		userId: null,
	});
	expect(updated.error).toBeUndefined();
	return key;
};

test("keeps a replaced file until its retention runs out", async () => {
	const id = await upload();
	const original = await currentKey(id);
	const replaced = await createToolkit(context).media.replaceFile({
		id,
		file: { fileName: "photo.png", mimeType: "image/png", body: png },
		actor,
	});
	expect(replaced.error).toBeUndefined();

	await cleanUpAfter(29);
	expect(await isStored(original)).toBe(true);
	await cleanUpAfter(31);
	expect(await isStored(original)).toBe(false);
	expect(await isHeld(original)).toBe(false);
	expect(await isStored(await currentKey(id))).toBe(true);
});

test("keeps the last crop, and every file of permanently deleted media", async () => {
	const id = await upload();
	const original = await currentKey(id);
	const first = await crop(id);
	const second = await crop(id);
	expect(await isHeld(first)).toBe(true);
	expect(await isHeld(second)).toBe(false);

	const deleted = await createToolkit(context).media.deleteSingle({
		id,
		hard: true,
		actor,
	});
	expect(deleted.error).toBeUndefined();
	for (const key of [original, first, second]) {
		expect(await isHeld(key)).toBe(true);
		expect(await isStored(key)).toBe(true);
	}
});

test("never deletes a file media uses again", async () => {
	const id = await upload();
	const key = await currentKey(id);
	await context.db.kysely
		.insertInto("lucid_media_removed_files")
		.values({
			key,
			storage_adapter_key: storage.key,
			file_size: png.byteLength,
			removed_at: new Date(Date.now() - 31 * DAY).toISOString(),
		})
		.execute();

	await cleanUpAfter(0);
	expect(await isStored(key)).toBe(true);
	expect(await isHeld(key)).toBe(false);
});

test("deletes files at once without a retention", async () => {
	const id = await upload();
	const key = await currentKey(id);
	const deleted = await createToolkit(withRetention(0)).media.deleteSingle({
		id,
		hard: true,
		actor,
	});
	expect(deleted.error).toBeUndefined();
	expect(await isStored(key)).toBe(false);
	expect(await isHeld(key)).toBe(false);
});
