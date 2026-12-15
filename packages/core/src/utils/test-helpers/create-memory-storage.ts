import { copy } from "../../libs/i18n/index.js";
import { toWebReadable } from "../../libs/media-storage/normalize-body.js";
import type { ResolvedMediaStorageAdapter } from "../../libs/media-storage/types.js";

/** Keeps uploaded files in memory, so each test site has its own storage. */
const createMemoryStorage = (): ResolvedMediaStorageAdapter => {
	const files = new Map<string, Uint8Array>();
	const missing = {
		error: { status: 404, message: copy.literal("Missing file") },
		data: undefined,
	};
	const unsupported = {
		error: { status: 500, message: copy.literal("Unsupported") },
		data: undefined,
	};
	return {
		type: "media-storage-adapter",
		key: "memory",
		createUploadSession: async () => unsupported,
		getDownloadUrl: async () => unsupported,
		getMeta: async (_, { key }) => {
			const file = files.get(key);
			if (!file) return missing;
			return {
				error: undefined,
				data: {
					size: file.byteLength,
					mimeType: null,
					etag: null,
					status: "ready",
				},
			};
		},
		stream: async (_, { key, range }) => {
			const file = files.get(key);
			if (!file) return missing;
			const body = range
				? file.slice(range.start, (range.end ?? file.byteLength - 1) + 1)
				: file;
			return {
				error: undefined,
				data: {
					contentLength: body.byteLength,
					contentType: undefined,
					body,
				},
			};
		},
		upload: async (_, { key, body }) => {
			const bytes = await new Response(toWebReadable(body)).arrayBuffer();
			files.set(key, new Uint8Array(bytes));
			return { error: undefined, data: {} };
		},
		delete: async (_, { key }) => {
			files.delete(key);
			return { error: undefined, data: undefined };
		},
		deleteMultiple: async (_, { keys }) => {
			for (const key of keys) files.delete(key);
			return { error: undefined, data: undefined };
		},
	};
};

export default createMemoryStorage;
