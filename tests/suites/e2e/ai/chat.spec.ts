import { callTool, failGenerate, reply, script } from "#harness/client";
import { expect, requires, test } from "#harness/playwright";
import { createChat, sendMessage, waitForRun } from "#shared/helpers/agent";
import {
	composerIn,
	repliesIn,
	sendFromComposer,
} from "#shared/helpers/agent-pages";
import {
	connectLucid,
	openGate,
	readEffects,
	uniqueGate,
	uniqueTag,
	waitAtGate,
} from "#shared/helpers/ai";

test.describe("chatting with an agent", () => {
	requires("agent:harness", "harness:outbox");

	test.beforeAll(async ({ lucid }) => {
		await connectLucid(lucid);
	});

	test("keeps composer choices accessible from the keyboard", async ({
		page,
		lucid,
	}) => {
		const chat = await createChat(await lucid.admin());
		await page.goto(`/admin/agent/chats/${chat.id}`);

		const add = page.getByRole("button", { name: "Add to message" });
		await expect(add).toBeEnabled();
		await add.press("Enter");
		await expect(
			page.getByRole("menuitem", { name: "Add media" }),
		).toBeFocused();
		await page.keyboard.press("ArrowRight");
		await expect(
			page.getByRole("menuitem", { name: "Select media" }),
		).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(add).toBeFocused();

		const model = page.getByRole("button", { name: /Model.*Harness Standard/ });
		await model.press("Enter");
		const effort = page.getByRole("slider", { name: "Reasoning" });
		await expect(effort).toHaveAttribute("aria-valuetext", "Low");
		await effort.press("ArrowRight");
		await expect(effort).toHaveAttribute("aria-valuetext", "High");
		await page.keyboard.press("Escape");
		await expect(model).toBeFocused();
		await expect(model).toHaveAccessibleName(/High/);
	});

	test("returns to the same welcome and draft when a new chat cannot be saved", async ({
		page,
	}) => {
		await page.goto("/admin");
		const composer = composerIn(page);
		await expect(composer).toBeEditable();
		const heading = page.getByRole("heading", { level: 1 });
		const welcome = (await heading.textContent()) ?? "";
		const draft = "Could you polish this paragraph?";
		await page.route(
			"**/api/v1/agent/conversations",
			(route) => route.fulfill({ status: 503 }),
			{ times: 1 },
		);

		await sendFromComposer(page, draft);

		await expect(
			page.getByText("Request failed", { exact: true }),
		).toBeVisible();
		await expect(composer).toHaveText(draft);
		await expect(heading).toHaveText(welcome);
		await expect(page).toHaveURL(/\/admin$/);
	});

	test("remembers the latest draft and respects a cleared message on reload", async ({
		page,
		lucid,
	}) => {
		const chat = await createChat(await lucid.admin());
		await page.goto(`/admin/agent/chats/${chat.id}`);
		const composer = composerIn(page);
		const draft = "Check the introduction before publishing.";

		await composer.fill(draft);
		await page.reload();
		await expect(composer).toHaveText(draft);

		await composer.clear();
		await page.reload();
		await expect(composer).toBeEmpty();
	});

	test("streams the agent's reply into the chat", async ({ page, lucid }) => {
		const chat = await createChat(await lucid.admin());

		await page.goto(`/admin/agent/chats/${chat.id}`);
		await sendFromComposer(
			page,
			`Hello ${script(reply("Hello from the harness."))}`,
		);

		await expect(
			repliesIn(page).getByText("Hello from the harness."),
		).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Send", exact: true }),
		).toBeVisible();
	});

	test.describe("image generation", () => {
		requires("feature:mediaStorage");

		test("replaces submitted settings with progress and offers a deliberate retry after an uncharged failure", async ({
			page,
			lucid,
		}) => {
			const admin = await lucid.admin();
			const chat = await createChat(admin);
			await sendMessage(
				admin,
				chat.id,
				script(
					callTool("lucid_media_generate_image", {
						prompt: "A lighthouse",
						title: "Lighthouse",
					}),
					reply("Here is the lighthouse."),
				),
			);
			await page.goto(`/admin/agent/chats/${chat.id}`);
			const prompt = page.getByRole("textbox", { name: "Direction" });
			const submit = page.getByRole("button", { name: /^(Continue|Confirm)$/ });
			const progress = page.getByText("Generating image…", { exact: true });
			const edited = `A lighthouse at dawn ${failGenerate(502, "ai_provider_retention_unavailable")}`;
			await prompt.fill(edited);
			await submit.click();
			await expect(prompt).toBeHidden();
			await expect(progress).toBeVisible();
			await expect(submit).toBeHidden();
			await expect(page.getByText(/No credits were charged/)).toBeVisible({
				timeout: 15_000,
			});
			await expect(progress).toBeHidden();
			await expect(
				page.getByRole("alert").filter({ hasText: "zero data retention" }),
			).toBeVisible();
			await page.reload();
			await expect(prompt).toHaveValue(edited);
			await prompt.fill("A lighthouse at sunset");
			await page.getByRole("button", { name: "Retry", exact: true }).click();
			await expect(prompt).toBeHidden();
			await expect(progress).toHaveCount(1);
			await expect(
				repliesIn(page).getByText("Here is the lighthouse."),
			).toBeVisible({ timeout: 15_000 });
			await expect(progress).toBeHidden();
		});
	});

	test("confirms a write before the agent makes it", async ({
		page,
		lucid,
	}) => {
		const chat = await createChat(await lucid.admin());
		const tag = uniqueTag("browser-confirm");

		await page.goto(`/admin/agent/chats/${chat.id}`);
		await sendFromComposer(
			page,
			script(
				callTool("harness_write", { tag, value: "from the browser" }),
				reply("Written."),
			),
		);
		await page.getByRole("button", { name: "Confirm", exact: true }).click();

		await expect(repliesIn(page).getByText("Written.")).toBeVisible();
		expect(
			(await readEffects(lucid, tag)).map((effect) => effect.value),
		).toEqual(["from the browser"]);
	});

	test("answers the agent's question from the question panel", async ({
		page,
		lucid,
	}) => {
		const chat = await createChat(await lucid.admin());

		await page.goto(`/admin/agent/chats/${chat.id}`);
		await sendFromComposer(
			page,
			script(
				callTool("lucid_user_ask", {
					question: "Which color?",
					options: ["Red", "Blue"],
				}),
				reply("Blue it is."),
			),
		);
		const choices = page.getByRole("list", { name: "Choices" });
		await expect(page.getByText("Which color?")).toBeVisible();
		await choices.getByRole("button", { name: "Blue" }).click();

		await expect(repliesIn(page).getByText("Blue it is.")).toBeVisible();
	});

	test("stops the agent mid-reply", async ({ page, lucid }) => {
		const admin = await lucid.admin();
		const chat = await createChat(admin);
		const gate = uniqueGate();

		await page.goto(`/admin/agent/chats/${chat.id}`);
		await sendFromComposer(page, script(reply("Too slow.", { gate })));
		await waitAtGate(lucid, gate);
		await page.getByRole("button", { name: "Stop", exact: true }).click();

		await expect(page.getByText("You stopped this reply.")).toBeVisible();
		await waitForRun(admin, chat.id, ["canceled"]);
		await openGate(lucid, gate);
		await expect(repliesIn(page).getByText("Too slow.")).toBeHidden();
	});

	test("keeps following a reply after the page reloads", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const chat = await createChat(admin);
		const gate = uniqueGate();

		await page.goto(`/admin/agent/chats/${chat.id}`);
		await sendFromComposer(page, script(reply("Worth the wait.", { gate })));
		await waitAtGate(lucid, gate);
		await page.reload();
		await openGate(lucid, gate);

		await expect(repliesIn(page).getByText("Worth the wait.")).toBeVisible();
		//* the reply shows before the run saves how it ended
		await waitForRun(admin, chat.id, ["completed"]);
	});

	test("opens an admin page a reply links to, with the chat beside it", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const chat = await createChat(admin);
		await sendMessage(
			admin,
			chat.id,
			script(reply("See [the team](/admin/users).")),
		);

		//* the chat only opens beside the page on screens wide enough to dock the panel
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/admin/agent/chats/${chat.id}`);
		await page.getByRole("link", { name: "the team" }).click();

		await expect(page).toHaveURL(/\/admin\/users$/);
		await expect(
			page
				.getByRole("complementary", { name: "Agent chat" })
				.getByText("See the team"),
		).toBeVisible();
	});
});
