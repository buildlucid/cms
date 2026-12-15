import { resolveConfigDefinition } from "@lucidcms/core/build";
import { sqlite } from "@lucidcms/sqlite";
import { afterEach, expect, test, vi } from "vitest";
import z from "zod";
import { node } from "../runtime.js";

afterEach(() => {
	vi.unstubAllEnvs();
});

test("resolves Node options once with the parsed environment", async () => {
	vi.stubEnv("LUCID_TEST_PARSED_PORT", "6543");
	const options = vi.fn(() => ({}));
	const runtime = node(options);
	await resolveConfigDefinition({
		definition: {
			runtime,
			env: z.object({ LUCID_TEST_PARSED_PORT: z.coerce.number() }),
			db: sqlite,
			config: () => ({ url: "http://localhost:6543", secrets: "a".repeat(64) }),
		},
	});
	expect(options).toHaveBeenCalledOnce();
	expect(options).toHaveBeenCalledWith(
		expect.objectContaining({ LUCID_TEST_PARSED_PORT: 6543 }),
	);
});

test("makes hosted email templates available without a filesystem artifact", async () => {
	const { config } = await resolveConfigDefinition({
		definition: {
			runtime: node(),
			db: sqlite,
			config: () => ({
				url: "http://localhost:6543",
				secrets: "a".repeat(64),
				email: { templates: { manual: "Manual template" } },
			}),
		},
		env: {},
		meta: {
			host: "astro",
			emailTemplates: {
				"nested/welcome": {
					html: "Hello {{name}}",
					lastModified: "2026-09-05T00:00:00.000Z",
				},
			},
		},
	});

	expect(config.email.templates).toEqual({
		manual: "Manual template",
		"nested/welcome": "Hello {{name}}",
	});
	expect(
		config.http.extensions.some(
			({ key }) => key === "runtime-node:static-assets",
		),
	).toBe(false);
});
