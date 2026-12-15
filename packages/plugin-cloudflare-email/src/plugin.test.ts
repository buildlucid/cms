import { expect, test } from "vitest";
import plugin from "./plugin.js";

const getArtifacts = async (options: Parameters<typeof plugin>[0]) =>
	(
		await plugin(options).hooks?.runtime?.({
			paths: { configPath: "/tmp/lucid.config.ts", projectRoot: "/tmp" },
			definition: {} as never,
			env: {},
		})
	)?.artifacts;

test("declares the events queue and its handler only when events are on", async () => {
	expect(await getArtifacts({ events: { queueName: "email-events" } })).toEqual(
		[
			{
				type: "cloudflare:bindings",
				custom: {
					bindings: {
						email: {},
						consumers: { LUCID_EMAIL_EVENTS: { queueName: "email-events" } },
					},
				},
			},
			{
				type: "cloudflare:worker-handler",
				custom: {
					event: "queue",
					module: "@lucidcms/cloudflare-email/worker",
					queue: "LUCID_EMAIL_EVENTS",
				},
			},
		],
	);
	expect(await getArtifacts({})).toEqual([
		{ type: "cloudflare:bindings", custom: { bindings: { email: {} } } },
	]);
});
