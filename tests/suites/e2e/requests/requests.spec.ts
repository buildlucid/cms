import { expect, type Page, requires, test } from "#harness/playwright";
import { PROPOSED_STORY_KEY } from "#shared/config/collections/proposed-story";
import { REVIEWED_STORY_KEY } from "#shared/config/collections/reviewed-story";
import {
	listDocumentIds,
	readDocument,
	titled,
} from "#shared/helpers/documents";
import {
	authorPermissions,
	contributorPermissions,
	createThroughRequest,
	openCreateRequest,
	readRequest,
	reviewerPermissions,
} from "#shared/helpers/requests";

/** The request a page has open, from its address, including a request's content pages. */
const requestIdOf = (page: Page) => {
	const id = Number(
		new URL(page.url()).pathname.match(/\/admin\/requests\/(\d+)/)?.[1],
	);
	if (!Number.isInteger(id)) {
		throw new Error(`${page.url()} isn't a request page.`);
	}
	return id;
};

const approveRequest = async (page: Page) => {
	await page.getByRole("button", { name: "Approve", exact: true }).click();
	await page
		.getByRole("dialog", { name: "Approve request" })
		.getByRole("button", { name: "Approve", exact: true })
		.click();
};

const approveAndComplete = async (page: Page) => {
	await approveRequest(page);
	await page.getByRole("button", { name: "Complete now", exact: true }).click();
	await page
		.getByRole("alertdialog", { name: "Complete request" })
		.getByRole("button", { name: "Complete now", exact: true })
		.click();
};

test.describe("requests in the admin", () => {
	requires(
		"harness:outbox",
		`collection:${REVIEWED_STORY_KEY}`,
		`collection:${PROPOSED_STORY_KEY}`,
	);
	//* each test invites people, which takes a while when every lane runs at once
	test.slow();

	test("the mobile Review menu counts requests awaiting this reviewer", async ({
		lucid,
		pageAs,
	}) => {
		const author = await lucid.user({
			permissions: authorPermissions(REVIEWED_STORY_KEY),
		});
		const reviewer = await lucid.user({
			permissions: reviewerPermissions(REVIEWED_STORY_KEY),
		});
		const { requestId } = await openCreateRequest(
			author.session,
			REVIEWED_STORY_KEY,
			{
				...titled("Review this story"),
				title: "Review this story",
				reviewerIds: [reviewer.id],
			},
		);
		const page = await pageAs(reviewer.session);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/admin");
		const shortcuts = page.getByRole("navigation", {
			name: "Quick navigation",
		});
		const review = shortcuts.getByRole("button", { name: /^Review/ });
		await expect(review).toHaveAccessibleName("Review, 1 awaiting your review");
		await review.click();
		await expect(
			page.getByRole("menuitem", { name: "Overview" }),
		).toBeVisible();
		const requests = page.getByRole("menuitem", { name: /Requests/ });
		await expect(requests).toHaveAccessibleName(
			"Requests, 1 awaiting your review",
		);
		await requests.click();
		await expect(page).toHaveURL(/\/admin\/requests$/);
		await expect(review).toHaveAttribute("aria-current", "true");
		await page
			.getByRole("row")
			.filter({ hasText: "Review this story" })
			.click();
		await expect(page).toHaveURL(new RegExp(`/admin/requests/${requestId}$`));
		await approveRequest(page);
		await expect(review).toHaveAccessibleName("Review");
	});

	test("an author can assign and remove a reviewer by keyboard without losing their place", async ({
		lucid,
		pageAs,
	}) => {
		const author = await lucid.user({
			permissions: authorPermissions(REVIEWED_STORY_KEY),
		});
		const reviewer = await lucid.user({
			permissions: reviewerPermissions(REVIEWED_STORY_KEY),
		});
		const { requestId } = await openCreateRequest(
			author.session,
			REVIEWED_STORY_KEY,
			titled("Choose a reviewer"),
		);
		const page = await pageAs(author.session);
		await page.goto(`/admin/requests/${requestId}`);
		const choose = page.getByRole("button", { name: "Choose reviewers" });
		await choose.press("Enter");
		const search = page.getByRole("textbox", { name: "Search", exact: true });
		await expect(search).toBeFocused();
		await search.fill(reviewer.credentials.username);
		const option = page.getByRole("menuitemcheckbox");
		await expect(option).toHaveCount(1);
		await expect(option).toHaveAccessibleName(
			new RegExp(reviewer.credentials.username),
		);
		await search.press("ArrowDown");
		await expect(option).toBeFocused();
		await page.keyboard.press("Enter");

		const remove = page.getByRole("button", {
			name: new RegExp(`^Remove .*${reviewer.credentials.username}`),
		});
		await expect(remove).toBeVisible();
		await expect(choose).toBeFocused();
		await choose.press("Shift+Tab");
		await expect(remove).toBeFocused();
		await remove.press("Enter");
		await expect(remove).toHaveCount(0);
		await expect(choose).toBeFocused();
		await expect(choose).not.toHaveAccessibleDescription(/Selected/);
	});

	test("an author requests a new story from the builder, and a reviewer approves and completes it", async ({
		lucid,
		pageAs,
	}) => {
		const admin = await lucid.admin();
		const title = `Requested ${crypto.randomUUID().slice(0, 8)}`;
		const author = await lucid.user({
			permissions: authorPermissions(REVIEWED_STORY_KEY),
		});
		const reviewer = await lucid.user({
			permissions: reviewerPermissions(REVIEWED_STORY_KEY),
		});
		const authorPage = await pageAs(author.session);

		await authorPage.goto(
			`/admin/collections/${REVIEWED_STORY_KEY}/latest/create`,
		);
		await authorPage.getByRole("textbox", { name: "Title" }).fill(title);
		await authorPage
			.getByRole("button", { name: "Request", exact: true })
			.click();
		const requestDialog = authorPage.getByRole("dialog", {
			name: "Request Reviewed story",
		});
		await requestDialog
			.getByRole("textbox", { name: "Request name" })
			.fill(`Create ${title}`);
		await requestDialog.getByRole("button", { name: "Send request" }).click();
		await expect(authorPage).toHaveURL(/\/admin\/requests\/\d+$/);
		const requestId = requestIdOf(authorPage);
		await expect(
			authorPage.getByRole("heading", { name: `Create ${title}` }),
		).toBeVisible();
		await expect(
			authorPage.getByRole("button", { name: "Approve", exact: true }),
		).toHaveCount(0);

		const reviewerPage = await pageAs(reviewer.session);
		await reviewerPage.goto(`/admin/requests/${requestId}`);
		await approveAndComplete(reviewerPage);

		await expect
			.poll(async () => (await readRequest(admin, requestId)).status)
			.toBe("completed");
		const [id] = await listDocumentIds(admin, REVIEWED_STORY_KEY, {
			"filter[fields.title]": title,
		});
		expect(id).toBeDefined();
	});

	test("a contributor proposes changes from the builder, and a reviewer lands them in latest", async ({
		lucid,
		pageAs,
	}) => {
		const admin = await lucid.admin();
		const id = await createThroughRequest(
			admin,
			PROPOSED_STORY_KEY,
			titled("Install"),
		);
		const contributor = await lucid.user({
			permissions: contributorPermissions(PROPOSED_STORY_KEY),
		});
		const reviewer = await lucid.user({
			permissions: reviewerPermissions(PROPOSED_STORY_KEY),
		});
		const contributorPage = await pageAs(contributor.session);

		await contributorPage.goto(
			`/admin/collections/${PROPOSED_STORY_KEY}/latest/${id}`,
		);
		await expect(
			contributorPage.getByText(/Your edits need review/),
		).toBeVisible();
		await contributorPage
			.getByRole("textbox", { name: "Title" })
			.fill("Install Lucid");
		await contributorPage
			.getByRole("button", { name: "Propose changes", exact: true })
			.click();
		const dialog = contributorPage.getByRole("dialog", {
			name: "Propose changes",
		});
		await expect(
			dialog.getByRole("textbox", { name: "Request name" }),
		).toHaveValue(/^Update /);
		await dialog.getByRole("button", { name: "Send for review" }).click();

		//* the editor carries on in the proposal, and latest is untouched until the request completes
		await expect(contributorPage).toHaveURL(
			new RegExp(`/admin/requests/\\d+/content/${PROPOSED_STORY_KEY}/${id}$`),
		);
		const requestId = requestIdOf(contributorPage);
		await expect(
			contributorPage.getByRole("textbox", { name: "Title" }),
		).toHaveValue("Install Lucid");
		expect(
			(await readDocument(admin, PROPOSED_STORY_KEY, id)).fields.title,
		).toBe("Install");

		const reviewerPage = await pageAs(reviewer.session);
		await reviewerPage.goto(`/admin/requests/${requestId}`);
		await approveAndComplete(reviewerPage);
		await expect
			.poll(
				async () =>
					(await readDocument(admin, PROPOSED_STORY_KEY, id)).fields.title,
			)
			.toBe("Install Lucid");
	});

	test("a reviewer's comment holds a request until the author resolves it", async ({
		lucid,
		pageAs,
	}) => {
		const admin = await lucid.admin();
		const author = await lucid.user({
			permissions: authorPermissions(REVIEWED_STORY_KEY),
		});
		const reviewer = await lucid.user({
			permissions: reviewerPermissions(REVIEWED_STORY_KEY),
		});
		const requested = await author.session.request<{
			data: { id: number; requestId: number };
		}>({
			method: "POST",
			path: `/api/v1/documents/${REVIEWED_STORY_KEY}/request`,
			body: { title: "Discussed in the browser", ...titled("Discussed") },
		});
		expect(requested.status).toBe(201);
		const { requestId } = requested.body.data;
		const path = `/admin/requests/${requestId}`;

		const reviewerPage = await pageAs(reviewer.session);
		await reviewerPage.goto(path);
		const comment = reviewerPage.getByRole("button", {
			name: "Leave a comment",
		});
		const editor = reviewerPage.getByRole("textbox", {
			name: "Leave a comment",
		});
		await comment.click();
		await expect(editor).toBeFocused();
		const addLink = reviewerPage
			.getByRole("toolbar", { name: "Formatting for Leave a comment" })
			.getByRole("button", { name: "Add link" });
		await addLink.press("Enter");
		const link = reviewerPage.getByRole("dialog", { name: "Add link" });
		await expect(link.getByRole("textbox", { name: "URL" })).toBeFocused();
		await reviewerPage.keyboard.press("Escape");
		await expect(addLink).toBeFocused();
		await reviewerPage.keyboard.press("Escape");
		await expect(editor).toBeFocused();
		await reviewerPage.keyboard.press("Escape");
		await expect(comment).toBeFocused();
		await reviewerPage.keyboard.press("Enter");
		await editor.fill("Could the title be clearer?");
		await reviewerPage
			.getByRole("button", { name: "Comment", exact: true })
			.click();
		await expect(
			reviewerPage.getByText("Could the title be clearer?"),
		).toBeVisible();
		await expect(
			reviewerPage.getByRole("button", { name: "Approve", exact: true }),
		).toBeDisabled();

		const authorPage = await pageAs(author.session);
		await authorPage.goto(path);
		await authorPage.getByRole("button", { name: "Comment status" }).click();
		await authorPage.getByRole("menuitemradio", { name: "Resolved" }).click();
		await expect
			.poll(async () => (await readRequest(admin, requestId)).openComments)
			.toBe(0);

		await reviewerPage.reload();
		await approveAndComplete(reviewerPage);
		await expect
			.poll(async () => (await readRequest(admin, requestId)).status)
			.toBe("completed");
	});

	test("asks for a reviewed environment from the builder's publish menu", async ({
		lucid,
		page,
	}) => {
		const admin = await lucid.admin();
		const id = await createThroughRequest(
			admin,
			REVIEWED_STORY_KEY,
			titled("Going to production"),
		);

		await page.goto(`/admin/collections/${REVIEWED_STORY_KEY}/latest/${id}`);
		await page.getByRole("button", { name: "Publish options" }).click();
		await page.getByRole("menuitem", { name: "Publish to Production" }).click();
		//* production is reviewed, so the dialog starts on a new request
		const dialog = page.getByRole("dialog", { name: "New request" });
		await dialog
			.getByRole("textbox", { name: "Request name" })
			.fill("Production launch");
		await dialog
			.getByRole("button", { name: "New request", exact: true })
			.click();
		await expect(page).toHaveURL(/\/admin\/requests\/\d+$/);

		await approveAndComplete(page);
		await expect
			.poll(async () => {
				const production = (await readDocument(admin, REVIEWED_STORY_KEY, id))
					.versions.production;
				return production !== null;
			})
			.toBe(true);
		expect(
			(await readDocument(admin, REVIEWED_STORY_KEY, id, "production")).fields
				.title,
		).toBe("Going to production");
	});

	test("asks for a story's deletion from the builder, as the collection reviews deleting", async ({
		lucid,
		page,
	}) => {
		const admin = await lucid.admin();
		const id = await createThroughRequest(
			admin,
			REVIEWED_STORY_KEY,
			titled("Going to the bin"),
		);

		await page.goto(`/admin/collections/${REVIEWED_STORY_KEY}/latest/${id}`);
		await page.getByRole("button", { name: "Show options" }).first().click();
		await page.getByRole("menuitem", { name: "Delete" }).click();
		const dialog = page.getByRole("alertdialog", {
			name: "Request Reviewed story Deletion",
		});
		await dialog
			.getByRole("textbox", { name: "Request name" })
			.fill("Retire the story");
		await dialog
			.getByRole("button", { name: "New request", exact: true })
			.click();
		await expect(page).toHaveURL(/\/admin\/requests\/\d+$/);
		expect((await readDocument(admin, REVIEWED_STORY_KEY, id)).isDeleted).toBe(
			false,
		);

		await approveAndComplete(page);
		await expect
			.poll(
				async () =>
					(await readDocument(admin, REVIEWED_STORY_KEY, id)).isDeleted,
			)
			.toBe(true);
	});

	test("duplicating a story where new ones are reviewed asks for the copy in a create request", async ({
		lucid,
		page,
	}) => {
		const admin = await lucid.admin();
		const id = await createThroughRequest(
			admin,
			REVIEWED_STORY_KEY,
			titled("Copied by request"),
		);

		await page.goto(`/admin/collections/${REVIEWED_STORY_KEY}/latest/${id}`);
		await page.getByRole("button", { name: "Show options" }).first().click();
		await page.getByRole("menuitem", { name: "Duplicate" }).click();
		const dialog = page.getByRole("alertdialog", {
			name: "Duplicate Reviewed story?",
		});
		await dialog
			.getByRole("textbox", { name: "Request name" })
			.fill("Copy the story");
		await dialog
			.getByRole("button", { name: "New request", exact: true })
			.click();
		await expect(page).toHaveURL(
			new RegExp(`/admin/requests/\\d+/content/${REVIEWED_STORY_KEY}/\\d+`),
		);
		await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(
			"Copied by request",
		);
	});
});
