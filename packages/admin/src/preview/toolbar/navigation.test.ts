// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installToolbarNavigation } from "./navigation.js";

const token = "a".repeat(43);

let cleanup = () => {};

/** Opens a link's context menu, as "Open in new tab" does. */
const openContextMenu = (anchor: HTMLAnchorElement) =>
	anchor.dispatchEvent(
		new MouseEvent("contextmenu", {
			bubbles: true,
			cancelable: true,
			button: 2,
		}),
	);

/** Sends a form as the browser does, without the navigation that follows. */
const submit = (form: HTMLFormElement, submitter?: HTMLElement) =>
	form.dispatchEvent(
		new SubmitEvent("submit", {
			bubbles: true,
			cancelable: true,
			submitter: submitter ?? null,
		}),
	);

const sentToken = (form: HTMLFormElement) => new FormData(form).get("preview");

beforeEach(() => {
	window.history.replaceState({}, "", `/about?preview=${token}`);
	document.body.innerHTML = "";
});

afterEach(() => {
	cleanup();
});

describe("installToolbarNavigation", () => {
	it("adds a navigable preview's token to a site link when its context menu opens, and takes it off other sites' links", () => {
		cleanup = installToolbarNavigation(window, { mode: "navigable", token });
		document.body.innerHTML = `<a id="own" href="/blog?page=2">Blog</a><a id="other" href="https://example.org/?preview=${token}">Other</a>`;
		const own = document.querySelector<HTMLAnchorElement>("#own");
		const other = document.querySelector<HTMLAnchorElement>("#other");
		if (!own || !other) throw new Error("missing links");

		openContextMenu(own);
		openContextMenu(other);

		expect(new URL(own.href).search).toBe(`?page=2&preview=${token}`);
		expect(other.href).toBe("https://example.org/");
		expect(other.referrerPolicy).toBe("no-referrer");
	});

	it("sends a navigable preview's token with the site's GET forms, for that submit only", async () => {
		cleanup = installToolbarNavigation(window, { mode: "navigable", token });
		document.body.innerHTML = `<form action="/search"><input name="q" value="kiln"><button>Search</button></form>`;
		const form = document.querySelector("form");
		if (!form) throw new Error("missing form");

		submit(form);
		expect(sentToken(form)).toBe(token);
		expect(new FormData(form).get("q")).toBe("kiln");
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(sentToken(form)).toBeNull();
	});

	it.each([
		["POST forms", `<form method="post" action="/contact"></form>`, null],
		[
			"a button that posts",
			`<form action="/search"><button formmethod="post">Send</button></form>`,
			"button",
		],
		[
			"forms to other sites",
			`<form action="https://example.org/search"></form>`,
			null,
		],
	])("leaves the preview on %s", (_label, markup, submitterSelector) => {
		cleanup = installToolbarNavigation(window, { mode: "navigable", token });
		document.body.innerHTML = markup;
		const form = document.querySelector("form");
		if (!form) throw new Error("missing form");

		submit(
			form,
			submitterSelector
				? (form.querySelector<HTMLElement>(submitterSelector) ?? undefined)
				: undefined,
		);
		expect(sentToken(form)).toBeNull();
	});

	it("adds no token to forms a script sends itself, or on scoped previews", () => {
		document.body.innerHTML = `<form action="/search"></form>`;
		const form = document.querySelector("form");
		if (!form) throw new Error("missing form");
		form.addEventListener("submit", (event) => event.preventDefault());

		cleanup = installToolbarNavigation(window, { mode: "navigable", token });
		submit(form);
		expect(sentToken(form)).toBeNull();

		cleanup();
		const scoped = document.createElement("form");
		scoped.action = "/search";
		document.body.append(scoped);
		cleanup = installToolbarNavigation(window, { mode: "scoped", token });
		submit(scoped);
		expect(sentToken(scoped)).toBeNull();
	});
});
