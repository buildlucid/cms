import { previewParams } from "@lucidcms/client/contract";
import type { PreviewMode } from "@lucidcms/types";
import { findLink, withoutPreviewParams } from "../links.js";
import { toolbarTagName } from "./constants.js";

const isSupportedNavigationUrl = (url: URL): boolean =>
	url.protocol === "http:" || url.protocol === "https:";

/**
 * Keeps a navigable preview on the site's own links and GET forms, and takes the token off links
 * that leave the preview: scoped previews' links, and links to other sites. Links are rewritten as
 * they're clicked or their context menu opens, so "Open in new tab" keeps the preview too. POST
 * forms and script navigations leave the preview. Returns its cleanup function.
 */
export const installToolbarNavigation = (
	targetWindow: Window,
	preview: { mode: PreviewMode; token: string },
): (() => void) => {
	const WindowForm = (targetWindow as Window & typeof globalThis)
		.HTMLFormElement;

	const onNavigate = (event: MouseEvent) => {
		if (event.type === "click" && event.button !== 0) return;
		if (event.type === "auxclick" && event.button !== 1) return;
		const anchor = findLink(targetWindow, event.target);
		if (!anchor || anchor.closest(toolbarTagName)) return;

		let url: URL;
		try {
			url = new URL(anchor.href, targetWindow.location.href);
		} catch {
			return;
		}
		if (!isSupportedNavigationUrl(url)) return;

		withoutPreviewParams(url);
		if (url.origin !== targetWindow.location.origin) {
			anchor.href = url.toString();
			anchor.referrerPolicy = "no-referrer";
			return;
		}
		if (preview.mode === "navigable" && !anchor.hasAttribute("download")) {
			url.searchParams.set(previewParams.token, preview.token);
		}
		anchor.href = url.toString();
	};

	// oxlint-disable-next-line lucid/comments -- order matters: scripts that take over a submit get no token
	// listens after the form's own handlers, so a submit a script takes over gets no token
	const onSubmit = (event: SubmitEvent) => {
		if (event.defaultPrevented || preview.mode !== "navigable") return;
		const form = event.target;
		if (!(form instanceof WindowForm)) return;

		const method = event.submitter?.getAttribute("formmethod") ?? form.method;
		if (method.toLowerCase() !== "get") return;
		let url: URL;
		try {
			url = new URL(
				event.submitter?.getAttribute("formaction") || form.action,
				targetWindow.location.href,
			);
		} catch {
			return;
		}
		if (
			!isSupportedNavigationUrl(url) ||
			url.origin !== targetWindow.location.origin ||
			form.elements.namedItem(previewParams.token)
		) {
			return;
		}

		const input = targetWindow.document.createElement("input");
		input.type = "hidden";
		input.name = previewParams.token;
		input.value = preview.token;
		form.append(input);
		// oxlint-disable-next-line lucid/comments -- browser reads form fields before removal runs
		// the browser reads the form's fields before this runs, so only this submit carries it
		targetWindow.setTimeout(() => input.remove(), 0);
	};

	targetWindow.document.addEventListener("click", onNavigate, true);
	targetWindow.document.addEventListener("auxclick", onNavigate, true);
	targetWindow.document.addEventListener("contextmenu", onNavigate, true);
	targetWindow.document.addEventListener("submit", onSubmit);
	return () => {
		targetWindow.document.removeEventListener("click", onNavigate, true);
		targetWindow.document.removeEventListener("auxclick", onNavigate, true);
		targetWindow.document.removeEventListener("contextmenu", onNavigate, true);
		targetWindow.document.removeEventListener("submit", onSubmit);
	};
};
