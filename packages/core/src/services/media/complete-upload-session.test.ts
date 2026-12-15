import { randomUUID } from "node:crypto";
import { afterAll, assert, beforeAll, expect, test, vi } from "vitest";
import { createTranslationStore } from "../../libs/i18n/index.js";
import type { ResolvedMediaStorageAdapter } from "../../libs/media-storage/types.js";
import {
	MediaAwaitingSyncRepository,
	MediaUploadSessionsRepository,
	UsersRepository,
} from "../../libs/repositories/index.js";
import createServiceContext from "../../utils/services/create-service-context.js";
import type { ServiceContext } from "../../utils/services/types.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import abortUploadSession from "./abort-upload-session.js";
import completeUploadSession from "./complete-upload-session.js";
import getUploadPartUrls from "./get-upload-part-urls.js";
import getUploadSession from "./get-upload-session.js";

const fixture = getTestConfig();
let context: ServiceContext;
let userId: number;

const unused = async () => {
	throw new Error("Unexpected storage operation");
};
const storage: ResolvedMediaStorageAdapter = {
	type: "media-storage-adapter",
	key: "filesystem",
	createUploadSession: unused,
	getDownloadUrl: unused,
	stream: unused,
	upload: unused,
	deleteMultiple: unused,
	delete: unused,
	getMeta: async () => ({
		error: undefined,
		data: { size: 10, mimeType: "image/png", etag: "etag", status: "ready" },
	}),
};

beforeAll(async () => {
	context = createServiceContext({
		config: await fixture.getConfig(),
		database: await fixture.getDatabase(),
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
		mediaStorage: [storage],
	});
	await fixture.migrate();
	const Users = new UsersRepository(context.db);
	const user = await Users.createSingle({
		data: { email: "owner@example.test", username: "owner", secret: "test" },
		returning: ["id"],
		validation: { enabled: true },
	});
	assert(user.data, JSON.stringify(user.error));
	userId = user.data.id;
});
afterAll(() => fixture.destroy());

const createSession = async (protocol: "http" | "multipart-parts" = "http") => {
	const sessionId = randomUUID();
	const Sessions = new MediaUploadSessionsRepository(context.db);
	const result = await Sessions.createSingle({
		data: {
			session_id: sessionId,
			key: sessionId,
			adapter_key: storage.key,
			adapter_upload_id: protocol === "http" ? null : "upload-id",
			part_size: protocol === "http" ? null : 5,
			public: false,
			protocol,
			status: "active",
			file_name: "example.png",
			mime_type: "image/png",
			file_size: 10,
			created_by: userId,
			created_at: new Date().toISOString(),
			updated_at: new Date().toISOString(),
			expires_at: new Date(Date.now() + 3_600_000).toISOString(),
		},
	});
	expect(result.error).toBeUndefined();
	return { sessionId, userId };
};

test("keeps the database free during verification while excluding competing completions and aborts", async () => {
	const input = await createSession();
	const adapter: ResolvedMediaStorageAdapter = {
		...storage,
		getMeta: async (ctx, params) => {
			expect(ctx.db.isTransaction).toBe(false);
			expect((await completeUploadSession(context, input)).error?.status).toBe(
				404,
			);
			expect((await abortUploadSession(context, input)).error?.status).toBe(
				404,
			);
			return storage.getMeta(ctx, params);
		},
	};
	const response = await completeUploadSession(
		{ ...context, mediaStorage: [adapter] },
		input,
	);
	expect(response.data?.key).toBe(input.sessionId);
	const Pending = new MediaAwaitingSyncRepository(context.db);
	const pending = await Pending.selectSingle({
		select: ["adapter_key"],
		where: [{ key: "key", operator: "=", value: input.sessionId }],
	});
	expect(pending.data?.adapter_key).toBe(storage.key);
	expect((await abortUploadSession(context, input)).error?.status).toBe(404);
});

test("only the owner can resume a stalled completion before the upload expires", async () => {
	const input = await createSession("multipart-parts");
	const adapter: ResolvedMediaStorageAdapter = {
		...storage,
		completeUploadSession: unused,
		listUploadParts: async () => ({
			error: undefined,
			data: { uploadedParts: [{ partNumber: 1, etag: "first" }] },
		}),
		getUploadPartUrls: async () => ({
			error: undefined,
			data: { parts: [{ partNumber: 2, url: "https://example.test/part-2" }] },
		}),
	};
	const ctx = { ...context, mediaStorage: [adapter] };
	const Sessions = new MediaUploadSessionsRepository(context.db);
	const now = Date.now();
	const claim = await Sessions.claim({
		...input,
		status: "completing",
		now: new Date(now).toISOString(),
	});
	expect(claim.data?.key).toBe(input.sessionId);
	const parts = { ...input, partNumbers: [2] };
	expect((await getUploadSession(ctx, input)).error?.status).toBe(404);
	expect((await getUploadPartUrls(ctx, parts)).error?.status).toBe(404);

	vi.useFakeTimers({ toFake: ["Date"] });
	try {
		vi.setSystemTime(now + 16 * 60_000);
		const other = { ...parts, userId: userId + 1 };
		expect((await getUploadSession(ctx, other)).error?.status).toBe(404);
		expect((await getUploadPartUrls(ctx, other)).error?.status).toBe(404);
		expect((await getUploadSession(ctx, input)).data?.canResume).toBe(true);
		expect(
			(await getUploadPartUrls(ctx, parts)).data?.parts[0]?.partNumber,
		).toBe(2);
		const session = await Sessions.selectSingle({
			select: ["status", "updated_at"],
			where: [{ key: "session_id", operator: "=", value: input.sessionId }],
		});
		expect(session.data?.status).toBe("completing");
		expect(session.data?.updated_at).toBe(new Date(now).toISOString());

		vi.setSystemTime(now + 61 * 60_000);
		expect((await getUploadSession(ctx, input)).error?.status).toBe(404);
		expect((await getUploadPartUrls(ctx, parts)).error?.status).toBe(404);
	} finally {
		vi.useRealTimers();
	}
});

test("accepts a multipart upload the provider already finished on an earlier attempt", async () => {
	const input = await createSession("multipart-parts");
	const getMeta = vi.fn(storage.getMeta);
	const adapter: ResolvedMediaStorageAdapter = {
		...storage,
		getMeta,
		completeUploadSession: async (ctx) => {
			expect(ctx.db.isTransaction).toBe(false);
			return {
				error: { status: 404 },
				data: undefined,
			};
		},
		getUploadPartUrls: unused,
		listUploadParts: unused,
	};
	const response = await completeUploadSession(
		{ ...context, mediaStorage: [adapter] },
		{
			...input,
			parts: [{ partNumber: 1, etag: "part-etag" }],
		},
	);
	expect(response.data?.key).toBe(input.sessionId);
	expect(getMeta).toHaveBeenCalledTimes(1);
});

test("retries deletion of a wrong-sized multipart file after the provider has joined the parts", async () => {
	const input = await createSession("multipart-parts");
	const deleteFile = vi
		.fn(storage.delete)
		.mockResolvedValueOnce({ error: { status: 503 }, data: undefined })
		.mockResolvedValueOnce({ error: undefined, data: undefined });
	const missingUpload = async () => ({
		error: { status: 404 },
		data: undefined,
	});
	const adapter: ResolvedMediaStorageAdapter = {
		...storage,
		delete: deleteFile,
		completeUploadSession: missingUpload,
		abortUploadSession: missingUpload,
		getUploadPartUrls: unused,
		listUploadParts: unused,
		getMeta: async () => ({
			error: undefined,
			data: { size: 5, mimeType: "image/png", etag: "etag", status: "ready" },
		}),
	};
	const ctx = { ...context, mediaStorage: [adapter] };
	const response = await completeUploadSession(ctx, {
		...input,
		parts: [{ partNumber: 1, etag: "part-etag" }],
	});
	expect(response.error?.status).toBe(400);
	expect((await abortUploadSession(ctx, input)).error).toBeUndefined();
	expect(deleteFile).toHaveBeenCalledTimes(2);
});

test("releases a failed completion so it can be retried when storage is restored", async () => {
	const input = await createSession();
	const response = await completeUploadSession(
		{ ...context, mediaStorage: [] },
		input,
	);
	expect(response.error?.status).toBe(500);
	expect((await completeUploadSession(context, input)).data?.key).toBe(
		input.sessionId,
	);
});

test("rolls back completion and releases the claim when tracking the upload fails", async () => {
	const input = await createSession();
	const Pending = new MediaAwaitingSyncRepository(context.db);
	const collision = await Pending.createSingle({
		data: {
			key: input.sessionId,
			adapter_key: "different-storage",
			public: false,
			timestamp: new Date().toISOString(),
		},
	});
	expect(collision.error).toBeUndefined();
	expect((await completeUploadSession(context, input)).error?.status).toBe(500);
	const Sessions = new MediaUploadSessionsRepository(context.db);
	const session = await Sessions.selectSingle({
		select: ["status"],
		where: [{ key: "session_id", operator: "=", value: input.sessionId }],
	});
	expect(session.data?.status).toBe("active");
});

test("a delayed verification cannot delete the file or release another attempt's claim", async () => {
	const input = await createSession();
	const adapter: ResolvedMediaStorageAdapter = {
		...storage,
		getMeta: async () => {
			const Sessions = new MediaUploadSessionsRepository(context.db);
			const retry = await Sessions.claim({
				...input,
				status: "completing",
				now: new Date(Date.now() + 30 * 60_000).toISOString(),
			});
			expect(retry.data?.key).toBe(input.sessionId);
			return {
				error: undefined,
				data: { size: 5, mimeType: "image/png", etag: "etag", status: "ready" },
			};
		},
	};
	const response = await completeUploadSession(
		{ ...context, mediaStorage: [adapter] },
		input,
	);
	expect(response.error?.status).toBe(404);
	expect((await abortUploadSession(context, input)).error?.status).toBe(404);
});

test("a failed abort can retry cleanup without reopening completion", async () => {
	const input = await createSession();
	const deleteFile = vi
		.fn(storage.delete)
		.mockResolvedValueOnce({ error: { status: 503 }, data: undefined })
		.mockResolvedValueOnce({ error: undefined, data: undefined });
	const ctx = {
		...context,
		mediaStorage: [{ ...storage, delete: deleteFile }],
	};
	expect((await abortUploadSession(ctx, input)).error?.status).toBe(503);
	expect((await completeUploadSession(ctx, input)).error?.status).toBe(404);
	expect((await abortUploadSession(ctx, input)).error).toBeUndefined();
	expect((await abortUploadSession(ctx, input)).error?.status).toBe(404);
});
