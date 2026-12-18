import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { hashPreviewToken } from "../../../utils/helpers/index.js";
import createServiceContext from "../../../utils/services/create-service-context.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import getTestConfig from "../../../utils/test-helpers/get-test-config.js";
import { createTranslationStore } from "../../i18n/index.js";
import getState from "./get-state/index.js";

const fixture = getTestConfig();
const expiresAt = "2099-01-01T00:00:00.000Z";
const previewHeaders = {
	"Cache-Control": "private, no-store",
	Pragma: "no-cache",
	"Referrer-Policy": "no-referrer",
	"X-Robots-Tag": "noindex, nofollow",
};

describe("previews.getState", () => {
	let context: ServiceContext;
	let token: string;
	let expiredToken: string;

	/** Adds a navigable preview session of the page and returns its token. */
	const createSession = async (expires: string) => {
		const sessionToken = randomBytes(32).toString("base64url");
		await context.db.kysely
			.insertInto("lucid_preview_sessions")
			.values({
				token_hash: hashPreviewToken(sessionToken),
				entry_collection_key: "page",
				entry_document_id: 1,
				entry_version_type: "latest",
				mode: "navigable",
				expires_at: expires,
			})
			.execute();
		return sessionToken;
	};

	/** Reads a URL's preview state, recording the response headers it sets. */
	const read = async (url: string) => {
		const headers: Record<string, string> = {};
		const result = await getState(context, {
			url,
			headers: {
				set: (name, value) => {
					headers[name] = value;
				},
			},
		});
		return { result, headers };
	};

	beforeAll(async () => {
		context = createServiceContext({
			config: await fixture.getConfig(),
			database: await fixture.getDatabase(),
			translationStore: createTranslationStore({
				defaultLocale: "en",
				bundles: { en: { admin: {}, server: {} } },
			}),
		});
		await fixture.migrate();
		await context.db.kysely
			.insertInto("lucid_collections")
			.values({ key: "page" })
			.execute();
		await context.db.kysely
			.insertInto("lucid_document_identities")
			.values({ collection_key: "page", document_id: 1, uid: randomUUID() })
			.execute();
		token = await createSession(expiresAt);
		expiredToken = await createSession("2000-01-01T00:00:00.000Z");
	});

	afterAll(() => fixture.destroy());

	test("reads a URL without a preview parameter as the published site and sets no headers", async () => {
		const { result, headers } = await read("https://example.com/about?q=1");

		expect(result).toEqual({ error: undefined, data: { kind: "published" } });
		expect(headers).toEqual({});
	});

	test("resolves the URL's token and keeps the response out of caches and search results", async () => {
		const { result, headers } = await read(
			`https://example.com/about?preview=${token}&previewContext=builder`,
		);

		expect(result).toEqual({
			error: undefined,
			data: {
				kind: "preview",
				token,
				mode: "navigable",
				expiresAt,
				entry: {
					collectionKey: "page",
					documentId: 1,
					version: "latest",
					versionId: null,
				},
				builder: true,
			},
		});
		expect(headers).toEqual(previewHeaders);
	});

	test.each([
		["an unknown token", () => "b".repeat(43), "preview_invalid"],
		["an expired token", () => expiredToken, "preview_expired"],
		["an empty value", () => "", "preview_invalid"],
	])(
		"answers %s with a 401 and still keeps it out of caches",
		async (_label, value, code) => {
			const { result, headers } = await read(
				`https://example.com/about?preview=${value()}`,
			);

			expect(result.error).toMatchObject({ status: 401, code });
			expect(headers).toEqual(previewHeaders);
		},
	);
});
