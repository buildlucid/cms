import { reply, script } from "#harness/client";
import {
	countQueries,
	describe,
	expect,
	requires,
	test,
} from "#harness/vitest";
import {
	createChat,
	queueMessage,
	sendMessage,
	waitForRun,
} from "#shared/helpers/agent";
import { connectLucid } from "#shared/helpers/ai";

const REPLY_QUERIES = 45;

describe("database queries per agent run", () => {
	requires("agent:harness", "queue:inline");

	test("a one-turn reply stays within its query budget", async ({ lucid }) => {
		await connectLucid(lucid);
		const admin = await lucid.admin();
		const chat = await createChat(admin);
		await sendMessage(admin, chat.id, script(reply("First.")));

		const queued = await queueMessage(admin, chat.id, script(reply("Done.")));
		expect(queued.status).toBe(202);
		await waitForRun(admin, chat.id, ["completed"]);
		expect(countQueries(queued)).toBeLessThanOrEqual(REPLY_QUERIES);
	});
});
