import { describe, expect, requires, test } from "#harness/vitest";
import { STORY_KEY } from "#shared/config/collections/story";
import { createContentReader, createDocument } from "#shared/helpers/documents";
import {
	createMedia,
	fetchCdn,
	files,
	getMedia,
	uploadFile,
	uploadMedia,
} from "#shared/helpers/media";

describe("dark mode images", () => {
	requires("feature:mediaStorage");

	test("a rejected image leaves its dark upload available for a retry", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const file = files.png();
		const dark = { key: await uploadFile(admin, file), fileName: file.name };
		const refused = await createMedia(admin, await uploadFile(admin, file), {
			title: "Map",
			fileName: file.name,
			body: {
				ownedImage: dark,
				// Locale validation runs after the attachment has been registered.
				title: [{ localeCode: "xx-missing", value: "Refused" }],
			},
		});
		expect(refused.status).toBe(400);
		const saved = await createMedia(admin, await uploadFile(admin, file), {
			title: "Map",
			fileName: file.name,
			body: { ownedImage: dark },
		});
		expect(saved.status).toBe(201);
		expect(saved.body.data).toMatchObject({ darkVariant: { key: dark.key } });
	});

	test("a failed parent crop rolls back a dark replacement and a retry saves both", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const file = files.png();
		const id = await uploadMedia(admin, { title: "Map", file });
		const path = `/api/v1/media/${id}`;
		const upload = async () => ({
			key: await uploadFile(admin, file),
			fileName: file.name,
		});
		const attached = await admin.request({
			method: "PATCH",
			path,
			body: { ownedImage: await upload() },
		});
		expect(attached.status).toBe(204);
		const before = await getMedia(admin, id);
		if (before.type !== "image" || !before.darkVariant) {
			throw new Error("Missing dark variant");
		}
		const dark = before.darkVariant;
		const replacement = { id: dark.id, ...(await upload()) };
		const update = (key: string) =>
			admin.request({
				method: "PATCH",
				path,
				body: {
					ownedImage: replacement,
					public: false,
					crop: {
						key,
						fileName: file.name,
						width: 4,
						height: 4,
						state: {
							x: 0,
							y: 0,
							width: 0.5,
							height: 0.5,
							rotation: 0,
							skewX: 0,
							skewY: 0,
						},
					},
				},
			});
		expect((await update("missing-crop")).status).toBe(400);
		expect(await getMedia(admin, id)).toMatchObject({
			public: true,
			sourceType: "original",
			darkVariant: dark,
		});
		expect((await fetchCdn(lucid.session(), dark.url)).status).toBe(200);
		expect((await update(await uploadFile(admin, file))).status).toBe(204);
		expect(await getMedia(admin, id)).toMatchObject({
			public: false,
			sourceType: "crop",
			darkVariant: { id: dark.id, key: replacement.key },
		});
	});

	test("refuses an edit for a different attachment and preserves the video poster", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const video = files.mp4();
		const file = files.png();
		const created = await createMedia(admin, await uploadFile(admin, video), {
			title: "Film",
			fileName: video.name,
			body: {
				ownedImage: {
					key: await uploadFile(admin, file),
					fileName: file.name,
					alt: [{ localeCode: null, value: "Frame" }],
				},
			},
		});
		expect(created.status).toBe(201);
		const item = created.body.data;
		if (item.type !== "video" || !item.poster) {
			throw new Error("Missing poster");
		}
		const other = await uploadMedia(admin, { title: "Other", file });
		const update = (id: number) =>
			admin.request({
				method: "PATCH",
				path: `/api/v1/media/${item.id}`,
				body: { ownedImage: { id, focalPoint: { x: 0.2, y: 0.7 } } },
			});
		expect((await update(other)).status).toBe(409);
		expect(await getMedia(admin, other)).toMatchObject({
			meta: { focalPoint: null },
		});
		expect((await update(item.poster.id)).status).toBe(204);
		expect(await getMedia(admin, item.id)).toMatchObject({
			poster: {
				key: item.poster.key,
				alt: item.poster.alt,
				meta: { focalPoint: { x: 0.2, y: 0.7 } },
			},
		});
	});

	test("serves a cropped variant through the parent and follows its access and lifetime", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const file = files.png();
		const dark = await uploadMedia(admin, { title: "Dark", file });
		const original = await getMedia(admin, dark);
		const crop = files.png({ width: 4, height: 4 });
		const cropped = await admin.request({
			method: "PATCH",
			path: `/api/v1/media/${dark}`,
			body: {
				crop: {
					key: await uploadFile(admin, crop),
					fileName: crop.name,
					width: 4,
					height: 4,
					state: {
						x: 0,
						y: 0,
						width: 0.5,
						height: 0.5,
						rotation: 0,
						skewX: 0,
						skewY: 0,
					},
				},
			},
		});
		expect(cropped.status).toBe(204);
		const created = await createMedia(admin, await uploadFile(admin, file), {
			title: "Map",
			fileName: file.name,
			body: { darkVariantId: dark },
		});
		expect(created.status).toBe(201);
		const image = created.body.data;
		if (image.type !== "image" || !image.darkVariant) {
			throw new Error("Missing dark mode image");
		}
		expect(image.sourceType).toBe("original");
		expect(image.darkVariant).toMatchObject({
			id: dark,
			sourceType: "crop",
			original: { url: original.url },
		});
		const read = await createContentReader(
			admin,
			lucid.session,
			[],
			["media:read", "media:resolve-url"],
		);
		const listed = await read("media", { "filter[id:in]": [dark, image.id] });
		expect(listed.body).toMatchObject({
			data: [{ id: image.id, darkVariant: { id: dark } }],
		});
		expect((await read(`media/${dark}`)).status).toBe(404);
		const url = image.darkVariant.url;
		expect((await read(`media/${dark}/url`)).body).toMatchObject({
			data: { url },
		});
		const path = `/api/v1/media/${image.id}`;
		expect((await fetchCdn(lucid.session(), url)).status).toBe(200);
		await admin.request({ method: "PATCH", path, body: { public: false } });
		for (const src of [original.url, url]) {
			expect((await fetchCdn(lucid.session(), src)).ok).toBe(false);
			expect((await fetchCdn(admin, src)).ok).toBe(true);
		}
		await admin.request({ method: "PATCH", path, body: { public: true } });
		await admin.request({ method: "DELETE", path });
		expect((await fetchCdn(lucid.session(), url)).ok).toBe(false);
		expect((await read(`media/${dark}/url`)).status).toBe(404);
		await admin.request({
			method: "POST",
			path: "/api/v1/media/restore",
			body: { ids: [image.id] },
		});
		expect((await fetchCdn(lucid.session(), url)).ok).toBe(true);
		await admin.request({ method: "DELETE", path: `${path}/permanent` });
		for (const src of [original.url, url]) {
			expect((await fetchCdn(admin, src)).status).toBe(404);
		}
	});

	test("rejects nesting and images in use without losing the current variant", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const upload = (title: string) =>
			uploadMedia(admin, { title, file: files.png() });
		const image = await upload("Map");
		const dark = await upload("Night");
		const next = await upload("Evening");
		const linked = await upload("Linked");
		await createDocument(admin, STORY_KEY, {
			fields: [
				{ key: "title", type: "text", value: "Uses map" },
				{ key: "media", type: "media", value: [linked] },
			],
		});
		const setDark = async (id: number, darkVariantId: number | null) =>
			(
				await admin.request({
					method: "PATCH",
					path: `/api/v1/media/${id}`,
					body: { darkVariantId },
				})
			).status;
		const darkUrl = (await getMedia(admin, dark)).url;
		expect(await setDark(image, dark)).toBe(204);
		expect(await setDark(image, image)).toBe(400);
		expect(await setDark(image, linked)).toBe(400);
		expect(await setDark(dark, next)).toBe(404);
		expect(await setDark(next, image)).toBe(400);
		expect(await setDark(next, dark)).toBe(404);
		expect(await getMedia(admin, image)).toMatchObject({
			darkVariant: { id: dark },
		});
		expect(await setDark(image, next)).toBe(204);
		expect((await fetchCdn(admin, darkUrl)).status).toBe(404);
		expect(await getMedia(admin, image)).toMatchObject({
			darkVariant: { id: next },
		});
		expect(await setDark(image, null)).toBe(204);
		expect(await getMedia(admin, image)).toMatchObject({ darkVariant: null });
	});

	describe("editor access", () => {
		requires("harness:outbox");
		test("keeps another editor's library image out of personal and unauthorized attachments", async ({
			lucid,
		}) => {
			const admin = await lucid.admin();
			const { session } = await lucid.user({
				permissions: ["media:create", "media:update", "media:read"],
			});
			const darkVariantId = await uploadMedia(admin, {
				title: "Library",
				file: files.png(),
			});
			const attach = async (owned: boolean) => {
				const file = files.png();
				return createMedia(
					session,
					await uploadFile(session, file, { public: !owned }),
					{ title: "Map", fileName: file.name, owned, body: { darkVariantId } },
				);
			};
			expect((await attach(true)).status).toBe(404);
			expect((await attach(false)).status).toBe(403);
			expect(await getMedia(admin, darkVariantId)).toMatchObject({
				public: true,
			});
		});
	});
});
