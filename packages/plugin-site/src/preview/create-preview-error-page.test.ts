import { expect, test } from "vitest";
import createPreviewErrorPage from "./create-preview-error-page.js";

test("links to the published page on the same site, even for a path that starts with //", () => {
	const page = createPreviewErrorPage(
		new URL("https://site.test//evil.example/login?page=2"),
	);

	expect(page).toContain('href="/evil.example/login?page=2"');
});
