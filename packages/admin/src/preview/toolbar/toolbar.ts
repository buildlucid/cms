import {
	normalizePreviewToken,
	previewParams,
} from "@lucidcms/client/contract";
import type {
	PreviewDocument,
	PreviewResolution,
	PreviewSession,
	PreviewToolbarOptions,
	PreviewToolbarRuntime,
} from "@lucidcms/types";
import { withoutPreviewParams } from "../links.js";
import { isSignedIn } from "./authentication.js";
import { adminMountPath, apiMountPath } from "./constants.js";
import { createToolbarElement, type ToolbarElement } from "./element.js";
import { installToolbarNavigation } from "./navigation.js";

type ActivePreview = PreviewResolution & { token: string };
type EditTarget = PreviewSession["entry"];

/** The `preview` parameter in the page's URL, the only thing that marks a preview. */
const readUrlToken = (targetWindow: Window) =>
	new URL(targetWindow.location.href).searchParams.get(previewParams.token);

const isResolution = (value: unknown): value is PreviewResolution => {
	if (typeof value !== "object" || value === null) return false;
	const { mode, expiresAt, entry } = value as Record<string, unknown>;
	return (
		(mode === "navigable" || mode === "scoped") &&
		typeof expiresAt === "string" &&
		Number.isFinite(Date.parse(expiresAt)) &&
		typeof entry === "object" &&
		entry !== null &&
		"collectionKey" in entry &&
		typeof entry.collectionKey === "string" &&
		"documentId" in entry &&
		typeof entry.documentId === "number"
	);
};

const fetchResolution = async (
	targetWindow: Window,
	host: URL,
	token: string,
	signal: AbortSignal,
): Promise<PreviewResolution | null> => {
	const response = await targetWindow.fetch(
		new URL(`${apiMountPath}/v1/content/previews/resolve`, host),
		{
			method: "POST",
			credentials: "omit",
			headers: {
				Accept: "application/json",
				"Content-Type": "application/json",
			},
			body: JSON.stringify({ token }),
			referrerPolicy: "no-referrer",
			signal,
		},
	);
	if (!response.ok) return null;
	const payload: unknown = await response.json();
	const data =
		typeof payload === "object" && payload !== null && "data" in payload
			? payload.data
			: null;
	return isResolution(data) ? data : null;
};

const cacheKey = (host: URL) => `lucid.preview:${host.origin}`;

/**
 * The CMS's answer for a token this tab resolved before, until it expires, which saves calls to the
 * rate-limited resolve endpoint while the site is browsed. It's only read for the URL's token.
 */
const readCachedPreview = (
	targetWindow: Window,
	host: URL,
	token: string,
): ActivePreview | null => {
	try {
		const value: unknown = JSON.parse(
			targetWindow.sessionStorage.getItem(cacheKey(host)) ?? "null",
		);
		if (
			isResolution(value) &&
			"token" in value &&
			value.token === token &&
			Date.parse(value.expiresAt) > Date.now()
		) {
			return { ...value, token };
		}
	} catch {
		return null;
	}
	return null;
};

const cachePreview = (
	targetWindow: Window,
	host: URL,
	preview: ActivePreview,
) => {
	try {
		targetWindow.sessionStorage.setItem(
			cacheKey(host),
			JSON.stringify(preview),
		);
	} catch {
		return;
	}
};

/** The preview the page's URL asks for, checked with the CMS unless this tab already has its answer. */
const resolvePreview = async (
	targetWindow: Window,
	host: URL,
	signal: AbortSignal,
): Promise<ActivePreview | null> => {
	const value = readUrlToken(targetWindow);
	if (value === null) return null;

	const cached = readCachedPreview(targetWindow, host, value);
	if (cached) return cached;

	const token = normalizePreviewToken(value);
	const resolution = token
		? await fetchResolution(targetWindow, host, token, signal)
		: null;
	if (!token || !resolution) {
		console.warn(
			"This Lucid preview link has expired or isn't valid, so the page shows the published site.",
		);
		return null;
	}

	const preview = { ...resolution, token };
	cachePreview(targetWindow, host, preview);
	return preview;
};

const toEditTarget = (document: PreviewDocument): EditTarget => ({
	collectionKey: document.collectionKey,
	documentId: document.id,
	version: document.version ?? "latest",
	versionId: document.meta?.versionId ?? null,
});

/** The admin page that edits a document's version, or null for a revision without its ID. */
const getEditHref = (host: URL, target: EditTarget): string | null => {
	const collection = `${host.origin}${adminMountPath}/collections/${encodeURIComponent(target.collectionKey)}`;
	if (target.version === "revision") {
		return target.versionId === null
			? null
			: `${collection}/revision/${target.documentId}/${target.versionId}`;
	}
	return `${collection}/${encodeURIComponent(target.version)}/${target.documentId}`;
};

/**
 * Starts the toolbar outside the builder frame. It keeps a navigable preview's token on the site's
 * links and forms, and offers exit and document edit links. The token stays in the address bar, so
 * reloads, history and copied URLs keep the preview.
 */
export const setupToolbar = (
	options: PreviewToolbarOptions,
): PreviewToolbarRuntime => {
	const targetWindow = window;
	const host = new URL(options.baseUrl);
	let document = options.document;
	let preview: ActivePreview | null = null;
	let signedIn = false;
	let element: ToolbarElement | null = null;
	let cleanupNavigation: () => void = () => undefined;
	let revision = 0;
	let pending: AbortController | null = null;
	let cleanedUp = false;

	const getEdit = () => {
		if (document) {
			return { target: toEditTarget(document), label: "Edit page" };
		}
		if (!preview) return null;
		return {
			target: preview.entry,
			label:
				preview.mode === "scoped" ? "Edit page" : "Edit previewed document",
		};
	};

	const render = () => {
		const edit = getEdit();
		const href = edit && signedIn ? getEditHref(host, edit.target) : null;
		if (!options.visible || (!preview && !href)) {
			element?.remove();
			element = null;
			return;
		}
		element ??= createToolbarElement(targetWindow);
		element.setModel({
			adminHref: `${host.origin}${adminMountPath}`,
			previewMode: preview?.mode ?? null,
			edit: edit && href ? { href, label: edit.label } : null,
			exitPreview: preview ? exit : null,
		});
	};

	const showPreview = (next: ActivePreview | null) => {
		preview = next;
		cleanupNavigation();
		cleanupNavigation = next
			? installToolbarNavigation(targetWindow, next)
			: () => undefined;
		render();
	};

	const reconcile = async () => {
		const current = ++revision;
		pending?.abort();
		const controller = new AbortController();
		pending = controller;

		const next = await resolvePreview(
			targetWindow,
			host,
			controller.signal,
		).catch(() => null);
		if (cleanedUp || current !== revision) return;
		showPreview(next);

		const edit = getEdit();
		signedIn = edit ? await isSignedIn(targetWindow, host) : false;
		if (cleanedUp || current !== revision) return;
		render();
	};

	const exit = async () => {
		if (!preview) return;
		revision += 1;
		pending?.abort();
		showPreview(null);

		const url = withoutPreviewParams(new URL(targetWindow.location.href));
		if (options.navigate) {
			await options.navigate(url);
			return;
		}
		targetWindow.location.assign(url.toString());
	};

	void reconcile();

	return {
		setDocument: (next) => {
			if (cleanedUp) return;
			document = next;
			void reconcile();
		},
		exit,
		cleanup: () => {
			if (cleanedUp) return;
			cleanedUp = true;
			pending?.abort();
			cleanupNavigation();
			element?.remove();
			element = null;
		},
	};
};
