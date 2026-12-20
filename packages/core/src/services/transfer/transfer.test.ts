import type { TransferDocumentEntry, TransferEntry } from "@lucidcms/types";
import { afterAll, assert, beforeAll, describe, expect, test } from "vitest";
import applyCollectionMigrations from "../../libs/collection/apply-collection-migrations.js";
import defineBrick from "../../libs/collection/define-brick.js";
import defineCollection from "../../libs/collection/define-collection.js";
import field from "../../libs/collection/definitions/fields/field.js";
import planCollectionMigrations from "../../libs/collection/plan-collection-migrations.js";
import { createTranslationStore } from "../../libs/i18n/index.js";
import createToolkit from "../../libs/toolkit/create-toolkit.js";
import type { TransferExportFile } from "../../libs/transfer/types.js";
import createServiceContext from "../../utils/services/create-service-context.js";
import createMemoryStorage from "../../utils/test-helpers/create-memory-storage.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import { mediaEntrySchema } from "../media/transfer/schema.js";
import syncCollections from "../sync/sync-collections.js";
import syncLocales from "../sync/sync-locales.js";

const png = Uint8Array.from(
	atob(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
	),
	(character) => character.charCodeAt(0),
);

const banner = defineBrick({
	key: "banner",
	fields: [
		field.text("heading", {
			localized: true,
		}),
	],
});
const pages = (withLegacy: boolean, reviewUpdates = false) => {
	const collection = defineCollection({
		key: "transfer-pages",
		mode: "multiple",
		localized: true,
		details: { labels: { singular: "Page", plural: "Pages" } },
		publishing: reviewUpdates ? { review: { update: true } } : undefined,
		bricks: { builder: [banner] },
		fields: [
			field.text("title", { localized: true }),
			field.media("hero", { localized: false }),
			field.relation("related", {
				collection: "transfer-pages",
				multiple: true,
				localized: false,
			}),
			field.richText("body", {
				localized: false,
				editor: { media: true, links: { internal: true } },
			}),
			field.json("settings", { localized: false }),
			field.repeater("links", {
				fields: [field.text("label", { localized: false })],
			}),
		],
	});
	return withLegacy
		? collection.insertFields([field.text("legacy", { localized: false })])
		: collection;
};
const notes = (review: boolean) =>
	defineCollection({
		key: "transfer-notes",
		mode: "multiple",
		details: { labels: { singular: "Note", plural: "Notes" } },
		publishing: review ? { review: { publish: [], create: true } } : undefined,
		fields: [field.text("title")],
	});

const createSite = async (options: {
	legacy?: boolean;
	review?: boolean;
	reviewUpdates?: boolean;
}) => {
	const fixture = getTestConfig();
	const config = await fixture.getConfig();
	const context = createServiceContext({
		config: {
			...config,
			collections: [
				pages(options.legacy ?? false, options.reviewUpdates),
				notes(options.review ?? false),
			],
			localization: {
				defaultLocale: "en",
				locales: [
					{ code: "en", label: "English" },
					{ code: "fr", label: "French" },
				],
			},
		},
		database: await fixture.getDatabase(),
		mediaStorage: [createMemoryStorage()],
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: { en: { admin: {}, server: {} } },
		}),
	});
	await fixture.migrate();
	expect((await syncLocales(context)).error).toBeUndefined();
	expect((await syncCollections(context)).error).toBeUndefined();
	const plan = await planCollectionMigrations(context);
	assert(plan.data, JSON.stringify(plan.error));
	expect(
		(await applyCollectionMigrations(context, plan.data)).error,
	).toBeUndefined();

	return { fixture, context, toolkit: createToolkit(context) };
};

const bundleFiles = (file: TransferExportFile): TransferExportFile => ({
	...file,
	resources: {
		...file.resources,
		media: (file.resources.media ?? []).map((entry): TransferEntry => ({
			...entry,
			file: `files/${entry.uid}.png`,
		})),
	},
});
const files = async (path: string) => ({
	fileName: path.split("/").at(-1) ?? "file.png",
	mimeType: "image/png",
	body: png,
});

describe("transfer", () => {
	const actor = { type: "system" } as const;
	let source: Awaited<ReturnType<typeof createSite>>;
	let target: Awaited<ReturnType<typeof createSite>>;
	let exported: TransferExportFile;
	let mediaId: number;
	let aboutId: number;
	let teamId: number;

	beforeAll(async () => {
		source = await createSite({ legacy: true });
		target = await createSite({});

		const media = await source.toolkit.media.uploadFile({
			actor,
			public: true,
			file: { fileName: "team.png", mimeType: "image/png", body: png },
			title: [{ localeCode: "en", value: "Our team" }],
			alt: [{ localeCode: "en", value: "Five people at a desk" }],
			width: 1,
			height: 1,
		});
		assert(media.data, JSON.stringify(media.error));
		mediaId = media.data.id;

		const team = await source.toolkit.documents.createSingle({
			collectionKey: "transfer-pages",
			actor,
			data: { fields: { title: { en: "Team", fr: "Équipe" } } },
		});
		assert(team.data, JSON.stringify(team.error));
		teamId = team.data.id;

		const about = await source.toolkit.documents.createSingle({
			collectionKey: "transfer-pages",
			actor,
			data: {
				fields: {
					title: { en: "About", fr: "À propos" },
					hero: [mediaId],
					related: [{ id: teamId, collectionKey: "transfer-pages" }],
					legacy: "Old",
					settings: { en: { key: "one" }, fr: { key: "two" } },
					body: {
						type: "doc",
						content: [
							{ type: "lucidMedia", attrs: { mediaId } },
							{
								type: "paragraph",
								content: [
									{
										type: "text",
										text: "Meet the team",
										marks: [
											{
												type: "link",
												attrs: {
													kind: "document",
													collectionKey: "transfer-pages",
													documentId: teamId,
												},
											},
										],
									},
								],
							},
						],
					},
					links: [{ fields: { label: "Contact" } }],
				},
				bricks: {
					builder: [
						{
							key: "banner",
							fields: { heading: { en: "Hello", fr: "Bonjour" } },
						},
					],
				},
			},
		});
		assert(about.data, JSON.stringify(about.error));
		aboutId = about.data.id;

		const linked = await source.toolkit.documents.updateSingle({
			collectionKey: "transfer-pages",
			id: teamId,
			actor,
			data: {
				fields: {
					related: [
						{ id: aboutId, collectionKey: "transfer-pages" },
						{ id: teamId, collectionKey: "transfer-pages" },
					],
				},
			},
		});
		assert(linked.data, JSON.stringify(linked.error));

		const file = await source.toolkit.transfer.export({
			actor,
			select: {
				documents: [{ collectionKey: "transfer-pages", ids: [aboutId] }],
			},
			linked: true,
		});
		assert(file.data, JSON.stringify(file.error));
		exported = bundleFiles(file.data);
	});
	afterAll(async () => {
		await source.fixture.destroy();
		await target.fixture.destroy();
	});

	test("transfers a private image pair as one entry and rolls both files back on failure", async () => {
		const dark = await source.toolkit.media.uploadFile({
			actor,
			file: { fileName: "night.png", mimeType: "image/png", body: png },
			origin: "ai_generated",
		});
		assert(dark.data, JSON.stringify(dark.error));
		const image = await source.toolkit.media.uploadFile({
			actor,
			file: { fileName: "day.png", mimeType: "image/png", body: png },
			origin: "ai_modified",
			darkVariantId: dark.data.id,
		});
		assert(image.data, JSON.stringify(image.error));
		const result = await source.toolkit.transfer.export({
			actor,
			select: { media: [image.data.id] },
		});
		assert(result.data, JSON.stringify(result.error));
		const entry = mediaEntrySchema.parse(result.data.resources.media?.[0]);
		assert(entry.darkVariant);
		expect(entry.darkVariant.fileName).toBe("night.png");
		const bundled = {
			...entry,
			file: "files/day.png",
			darkVariant: { ...entry.darkVariant, file: "files/night.png" },
		};
		const file = { ...result.data, resources: { media: [bundled] } };

		const invalid = { ...bundled, fileName: "day.txt", mimeType: "text/plain" };
		const failed = await target.toolkit.transfer.import({
			actor,
			file: { ...file, resources: { media: [invalid] } },
			files: async (path) =>
				path === bundled.file
					? {
							fileName: "day.txt",
							mimeType: "text/plain",
							body: new TextEncoder().encode("bad file"),
						}
					: files(path),
		});
		expect(failed.data?.items[0]?.status).toBe("failed");

		const paths: string[] = [];
		const imported = await target.toolkit.transfer.import({
			actor,
			file,
			files: async (path) => {
				paths.push(path);
				return files(path);
			},
		});
		expect(paths).toEqual(["files/day.png", "files/night.png"]);
		expect(imported.data?.items).toMatchObject([{ status: "created" }]);
		const restored = await target.toolkit.media.getSingle({
			actor,
			id: Number(imported.data?.items[0]?.id),
		});
		expect(restored.data).toMatchObject({
			public: false,
			fileName: "day.png",
			origin: "ai_modified",
			darkVariant: { fileName: "night.png", origin: "ai_generated" },
		});
	});

	test("exports the selection with its linked documents and media", () => {
		const documents = exported.resources.documents ?? [];
		expect(documents.map((entry) => entry.uid)).toHaveLength(2);
		expect(exported.resources.media).toHaveLength(1);

		const about = documents.find(
			(entry) =>
				"label" in entry &&
				entry.label === "About" &&
				entry.refs?.media?.[String(mediaId)],
		);
		assert(about);
		expect(about.refs?.documents?.[`transfer-pages:${teamId}`]).toBe(
			documents.find((entry) => entry !== about)?.uid,
		);
	});

	test("checks without saving, then imports and rewrites links to this site's records", async () => {
		const checked = await target.toolkit.transfer.import({
			actor,
			file: exported,
			dryRun: true,
		});
		assert(checked.data, JSON.stringify(checked.error));
		expect(
			checked.data.items.map((item) => [item.resource, item.status]),
		).toEqual([
			["media", "created"],
			["documents", "created"],
			["documents", "created"],
		]);
		const empty = await target.toolkit.documents.getMultiple({
			collectionKey: "transfer-pages",
			version: "latest",
		});
		expect(empty.data?.items).toHaveLength(0);

		const imported = await target.toolkit.transfer.import({
			actor,
			file: exported,
			files,
		});
		assert(imported.data, JSON.stringify(imported.error));
		expect(imported.data.items.map((item) => item.status)).toEqual([
			"created",
			"created",
			"created",
		]);

		const ids = Object.fromEntries(
			imported.data.items.map((item) => [item.label, item.id]),
		);
		const newMediaId = Number(ids["team.png"]);
		const [aboutKey, newAboutId] = String(ids.About).split(":");
		const newTeamId = Number(String(ids.Team).split(":")[1]);
		expect(aboutKey).toBe("transfer-pages");
		expect(
			imported.data.items.find((item) => item.label === "About")?.warnings,
		).toEqual(["Left out what this site's collection doesn't have: legacy."]);

		const about = await target.toolkit.documents.getEditable({
			collectionKey: "transfer-pages",
			id: Number(newAboutId),
		});
		assert(about.data, JSON.stringify(about.error));
		expect(about.data.data.fields).toMatchObject({
			title: { en: "About", fr: "À propos" },
			hero: [newMediaId],
			related: [{ id: newTeamId, collectionKey: "transfer-pages" }],
			settings: { en: { key: "one" }, fr: { key: "two" } },
			links: [{ fields: { label: "Contact" } }],
		});
		expect(about.data.data.fields.body).toMatchObject({
			content: [
				{ type: "lucidMedia", attrs: { mediaId: newMediaId } },
				{
					content: [{ marks: [{ attrs: { documentId: newTeamId } }] }],
				},
			],
		});
		expect(about.data.data.bricks.builder).toMatchObject([
			{ key: "banner", fields: { heading: { en: "Hello", fr: "Bonjour" } } },
		]);

		const team = await target.toolkit.documents.getEditable({
			collectionKey: "transfer-pages",
			id: newTeamId,
		});
		expect(team.data?.data.fields.related).toEqual([
			{ id: Number(newAboutId), collectionKey: "transfer-pages" },
			{ id: newTeamId, collectionKey: "transfer-pages" },
		]);

		const media = await target.toolkit.media.getSingle({
			actor,
			id: newMediaId,
		});
		expect(media.data).toMatchObject({
			title: { en: "Our team" },
			public: true,
		});
	});

	test("re-imports without changes and imports copies as new documents", async () => {
		const again = await target.toolkit.transfer.import({
			actor,
			file: exported,
			files,
		});
		assert(again.data, JSON.stringify(again.error));
		expect(again.data.items.map((item) => item.status)).toEqual([
			"unchanged",
			"unchanged",
			"unchanged",
		]);

		const copies = await target.toolkit.transfer.import({
			actor,
			file: exported,
			mode: "copy",
			files,
		});
		assert(copies.data, JSON.stringify(copies.error));
		expect(copies.data.items.map((item) => item.status)).toEqual([
			"unchanged",
			"created",
			"created",
		]);

		const documents = await target.toolkit.documents.getMultiple({
			collectionKey: "transfer-pages",
			version: "latest",
		});
		expect(documents.data?.items).toHaveLength(4);
	});

	test("links documents created in the same import when skipping what's already there", async () => {
		const fresh = await createSite({});
		try {
			const imported = await fresh.toolkit.transfer.import({
				actor,
				file: exported,
				mode: "skip",
				files,
			});
			assert(imported.data, JSON.stringify(imported.error));
			expect(imported.data.items.map((item) => item.status)).toEqual([
				"created",
				"created",
				"created",
			]);

			const ids = Object.fromEntries(
				imported.data.items.map((item) => [
					item.label,
					Number(item.id?.split(":")[1]),
				]),
			);
			const team = await fresh.toolkit.documents.getEditable({
				collectionKey: "transfer-pages",
				id: ids.Team ?? 0,
			});
			expect(team.data?.data.fields.related).toEqual([
				{ id: ids.About, collectionKey: "transfer-pages" },
				{ id: ids.Team, collectionKey: "transfer-pages" },
			]);
		} finally {
			await fresh.fixture.destroy();
		}
	});

	test("a toolkit transaction can roll back a document group when an entry fails", async () => {
		const collectionKey = "transfer-notes";
		const ids: number[] = [];
		for (const title of ["One", "Two"]) {
			const note = await source.toolkit.documents.createSingle({
				collectionKey,
				actor,
				data: { fields: { title } },
			});
			assert(note.data, JSON.stringify(note.error));
			ids.push(note.data.id);
		}
		const exported = await source.toolkit.transfer.export({
			actor,
			select: { documents: [{ collectionKey, ids }] },
		});
		assert(exported.data, JSON.stringify(exported.error));
		const documents = exported.data.resources.documents;
		assert(documents?.length === 2);

		const fresh = await createSite({});
		try {
			const list = () =>
				fresh.toolkit.documents.getMultiple({
					collectionKey,
					version: "latest",
				});
			{
				await using tx = await fresh.toolkit.startTransaction();
				const partial = await tx.transfer.import({
					actor,
					file: {
						...exported.data,
						resources: {
							documents: [
								documents[0],
								{ ...documents[1], collectionKey: "missing" },
							],
						},
					},
				});
				expect(partial.data?.items.map((item) => item.status)).toEqual([
					"created",
					"failed",
				]);
			}
			expect((await list()).data?.items).toHaveLength(0);

			await using tx = await fresh.toolkit.startTransaction();
			const imported = await tx.transfer.import({ actor, file: exported.data });
			expect(imported.data?.items.map((item) => item.status)).toEqual([
				"created",
				"created",
			]);
			await tx.commit();
			expect((await list()).data?.items).toHaveLength(2);
		} finally {
			await fresh.fixture.destroy();
		}
	});

	test("opens create requests where new documents are reviewed and reports links it can't make", async () => {
		const note = await source.toolkit.documents.createSingle({
			collectionKey: "transfer-notes",
			actor,
			data: { fields: { title: "Draft note" } },
		});
		assert(note.data, JSON.stringify(note.error));

		const file = await source.toolkit.transfer.export({
			actor,
			select: {
				documents: [
					{ collectionKey: "transfer-notes", ids: [note.data.id] },
					{ collectionKey: "transfer-pages", ids: [teamId] },
				],
			},
		});
		assert(file.data, JSON.stringify(file.error));

		const fresh = await createSite({ review: true });
		try {
			const imported = await fresh.toolkit.transfer.import({
				actor,
				file: file.data,
			});
			assert(imported.data, JSON.stringify(imported.error));

			const noteResult = imported.data.items.find(
				(item) => item.label === "Draft note",
			);
			expect(noteResult?.status).toBe("requested");
			const teamResult = imported.data.items.find(
				(item) => item.label === "Team",
			);
			expect(teamResult).toMatchObject({
				status: "created",
				warnings: ["Left out links this site can't make: Document (1)."],
			});

			const requested = await fresh.toolkit.transfer.import({
				actor,
				file: file.data,
			});
			expect(
				requested.data?.items.find((item) => item.label === "Draft note")
					?.status,
			).toBe("requested");
		} finally {
			await fresh.fixture.destroy();
		}
	});

	test("proposes changes where updates are reviewed, once per document even when its links wait for a later pass", async () => {
		const reviewed = await createSite({ reviewUpdates: true });
		try {
			const first = await source.toolkit.documents.createSingle({
				collectionKey: "transfer-pages",
				actor,
				data: { fields: { title: { en: "First" } } },
			});
			assert(first.data, JSON.stringify(first.error));
			const initial = await source.toolkit.transfer.export({
				actor,
				select: {
					documents: [
						{ collectionKey: "transfer-pages", ids: [first.data.id] },
					],
				},
			});
			assert(initial.data, JSON.stringify(initial.error));
			const created = await reviewed.toolkit.transfer.import({
				actor,
				file: initial.data,
			});
			expect(created.data?.items.map((item) => item.status)).toEqual([
				"created",
			]);

			const second = await source.toolkit.documents.createSingle({
				collectionKey: "transfer-pages",
				actor,
				data: {
					fields: {
						title: { en: "Second" },
						related: [{ collectionKey: "transfer-pages", id: first.data.id }],
					},
				},
			});
			assert(second.data, JSON.stringify(second.error));
			const revised = await source.toolkit.documents.updateSingle({
				collectionKey: "transfer-pages",
				id: first.data.id,
				actor,
				data: {
					fields: {
						title: { en: "First, revised" },
						related: [{ collectionKey: "transfer-pages", id: second.data.id }],
					},
				},
			});
			assert(revised.data, JSON.stringify(revised.error));
			const file = await source.toolkit.transfer.export({
				actor,
				select: {
					documents: [
						{ collectionKey: "transfer-pages", ids: [first.data.id] },
					],
				},
				linked: true,
			});
			assert(file.data, JSON.stringify(file.error));
			const documents = [
				...((file.data.resources.documents ?? []) as TransferDocumentEntry[]),
			].toSorted(
				(a, b) =>
					Number(b.label === "First, revised") -
					Number(a.label === "First, revised"),
			);

			const imported = await reviewed.toolkit.transfer.import({
				actor,
				file: {
					...file.data,
					resources: { ...file.data.resources, documents },
				},
				mode: "upsert",
			});
			assert(imported.data, JSON.stringify(imported.error));
			expect(imported.data.items.map((item) => item.status).toSorted()).toEqual(
				["created", "requested"],
			);
			const requests = await reviewed.toolkit.requests.getMultiple();
			assert(requests.data, JSON.stringify(requests.error));
			expect(requests.data.items.map((request) => request.type)).toEqual([
				"update",
			]);
		} finally {
			await reviewed.fixture.destroy();
		}
	});
});
