import { previewParams } from "@lucidcms/client/contract";
import { withoutPreviewParams } from "@/preview/links";
import {
	createPreviewMessage,
	handlePreviewMessage,
	isPreviewPageMessage,
	isSamePreviewTarget,
	type PreviewBuilderMessages,
	type PreviewEditing,
	type PreviewTarget,
	type PreviewHover,
	type PreviewDragged,
	type PreviewPlace,
	type PreviewMessageHandlers,
	type PreviewMessagePayload,
	type PreviewPageMessages,
	type PreviewScrollState,
} from "@/preview/protocol";

const CAPTURE_TIMEOUT_MS = 150;
const MARKUP_TIMEOUT_MS = 2000;
const MARKUP_LOAD_WAIT_MS = 10000;
const RESTORE_TIMEOUT_MS = 5000;
const READY_GRACE_MS = 1500;
const SHOWN_HISTORY = 20;

type PendingCapture = {
	requestId: string;
	resolve: (state: PreviewScrollState | null) => void;
	timeout: number;
};

type PendingMarkup = {
	resolve: (html: string | null) => void;
	timeout: number;
};

const reportedStatic = new Set<string>();

const reportStatic = (pageKey: string | null) => {
	if (pageKey === null || reportedStatic.has(pageKey)) return;
	reportedStatic.add(pageKey);
	console.info(
		`Lucid preview: ${pageKey} didn't start Lucid's preview script, so it reloads after every change. Call setupPreview() from @lucidcms/client/preview on the page to update it in place.`,
	);
};

type FramePage =
	| { state: "loading" }
	| { state: "ready"; updates: boolean }
	| { state: "static" };

/**
 * Connects preview scrolling, field focus, editing and content updates. Reloads pages without
 * update handlers, and queues updates during navigation and while a field is typed into.
 */
export const createPreviewBridge = (options?: {
	onFocusField?: (target: PreviewTarget) => void;
	/** Runs when the page asks to move a brick or item, after a drag or keyboard move. */
	onMove?: (
		target: PreviewTarget,
		place: PreviewPlace,
		anchor: PreviewTarget,
	) => void;
	/** Runs with what the pointer is over on the page, or null when the page goes or edit mode ends. */
	onHover?: (hover: PreviewHover | null) => void;
	/** Runs when the user clears the page's selection, or makes their own. */
	onDeselect?: () => void;
	/** Runs when the bridge reloads the frame, eg. to show a loading state. */
	onReload?: () => void;
	/** Runs when a link on the page is clicked, which the preview doesn't follow, with where it goes when that's on the previewed site. */
	onNavigationLocked?: (href: string | null) => void;
	/** Runs when the page asks to edit a selected field, with the text its element shows when that's all it holds. */
	onEdit?: (target: PreviewTarget, text: string | null) => void;
	/** Runs with the text typed into a field on the page so far. */
	onInlineInput?: (target: PreviewTarget, value: string) => void;
	/** Runs when inline editing ends, including on page unload. */
	onInlineEnd?: (target: PreviewTarget, canceled: boolean) => void;
	/** Runs when a page loads with its runtime or shows an update, so what's read from it can be read again. */
	onPageChange?: () => void;
}) => {
	let frame: HTMLIFrameElement | null = null;
	let page: FramePage = { state: "loading" };
	let editing: PreviewEditing | null = null;
	let dragged: PreviewDragged | null = null;
	let typing: PreviewTarget | null = null;
	let highlighted: PreviewTarget | null = null;
	let pendingRevision: number | null = null;
	let latestRevision = 0;
	let shownAt: Array<{ revision: number; at: number }> = [];
	let readyGrace: number | undefined;
	let requestSequence = 0;
	let pendingCapture: PendingCapture | null = null;
	const pendingMarkup = new Map<string, PendingMarkup>();
	let awaitingPage: Array<() => void> = [];
	let pendingRestore: PreviewScrollState | null = null;
	let restoreTimeout: number | undefined;

	const getFrameOrigin = (): string | null => {
		if (!frame?.isConnected) return null;
		try {
			return new URL(frame.src, window.location.href).origin;
		} catch {
			return null;
		}
	};

	const clearCapture = (state: PreviewScrollState | null = null) => {
		if (!pendingCapture) return;
		window.clearTimeout(pendingCapture.timeout);
		pendingCapture.resolve(state);
		pendingCapture = null;
	};

	const clearRestoreTimeout = () => {
		if (restoreTimeout !== undefined) {
			window.clearTimeout(restoreTimeout);
			restoreTimeout = undefined;
		}
	};
	const clearReadyGrace = () => {
		window.clearTimeout(readyGrace);
		readyGrace = undefined;
	};
	const getPageKey = (url: string): string | null => {
		try {
			return withoutPreviewParams(new URL(url)).toString();
		} catch {
			return null;
		}
	};
	const getPreviewUrl = (pageKey: string, frameUrl: string): string => {
		try {
			const url = new URL(pageKey);
			const source = new URL(frameUrl);
			if (url.origin !== source.origin) return frameUrl;
			for (const name of Object.values(previewParams)) {
				const value = source.searchParams.get(name);
				if (value !== null) url.searchParams.set(name, value);
			}
			return url.toString();
		} catch {
			return frameUrl;
		}
	};

	const getSameOriginLocation = (): string | null => {
		try {
			const href = frame?.contentWindow?.location.href;
			return href && href !== "about:blank" ? href : null;
		} catch {
			return null;
		}
	};

	const queueScrollRestore = (
		state: PreviewScrollState | null,
		targetUrl?: string,
	) => {
		clearRestoreTimeout();
		const pageKey = targetUrl ? getPageKey(targetUrl) : null;
		pendingRestore = state && pageKey ? { ...state, pageKey } : state;
		if (state) {
			restoreTimeout = window.setTimeout(() => {
				pendingRestore = null;
				restoreTimeout = undefined;
			}, RESTORE_TIMEOUT_MS);
		}
	};

	const captureScroll = (): Promise<PreviewScrollState | null> => {
		if (pendingRestore) return Promise.resolve(pendingRestore);

		const frameOrigin = getFrameOrigin();
		const frameWindow = frame?.contentWindow;
		if (!frameOrigin || !frameWindow) return Promise.resolve(null);

		clearCapture();
		requestSequence += 1;
		const requestId = `preview-scroll-${requestSequence}`;
		return new Promise((resolve) => {
			pendingCapture = {
				requestId,
				resolve,
				timeout: window.setTimeout(() => clearCapture(), CAPTURE_TIMEOUT_MS),
			};
			frameWindow.postMessage(
				createPreviewMessage({
					type: "captureScroll",
					requestId,
				}),
				frameOrigin,
			);
		});
	};

	const settleMarkup = (requestId: string, html: string | null) => {
		const pending = pendingMarkup.get(requestId);
		if (!pending) return;
		window.clearTimeout(pending.timeout);
		pendingMarkup.delete(requestId);
		pending.resolve(html);
	};

	const flushAwaitingPage = () => {
		const waiting = awaitingPage;
		awaitingPage = [];
		for (const run of waiting) run();
	};

	const captureMarkup = (): Promise<string | null> => {
		if (page.state === "loading" && frame) {
			return new Promise((resolve) => {
				const timeout = window.setTimeout(() => {
					awaitingPage = awaitingPage.filter((run) => run !== send);
					resolve(null);
				}, MARKUP_LOAD_WAIT_MS);
				const send = () => {
					window.clearTimeout(timeout);
					void captureMarkup().then(resolve);
				};
				awaitingPage.push(send);
			});
		}
		if (page.state !== "ready" || !getFrameOrigin()) {
			return Promise.resolve(null);
		}

		requestSequence += 1;
		const requestId = `preview-markup-${requestSequence}`;
		return new Promise((resolve) => {
			pendingMarkup.set(requestId, {
				resolve,
				timeout: window.setTimeout(
					() => settleMarkup(requestId, null),
					MARKUP_TIMEOUT_MS,
				),
			});
			postToRuntime({ type: "captureMarkup", requestId });
		});
	};

	const endTyping = (canceled: boolean) => {
		const target = typing;
		if (!target) return;
		typing = null;
		options?.onInlineEnd?.(target, canceled);
	};

	const expectLoad = () => {
		endTyping(false);
		clearReadyGrace();
		page = { state: "loading" };
		options?.onHover?.(null);
	};

	const reload = async () => {
		if (!frame) return;
		const hadRuntime = page.state === "ready";
		expectLoad();
		const scrollState = hadRuntime ? await captureScroll() : null;
		// oxlint-disable-next-line typescript/no-unnecessary-condition -- frame is cleared by destroy while captureScroll awaits
		if (!frame) return;

		// oxlint-disable-next-line lucid/comments -- frame.src is stale after in-frame navigation
		// The frame's src stays the first page, even after its page navigates.
		const url = scrollState
			? getPreviewUrl(scrollState.pageKey, frame.src)
			: (getSameOriginLocation() ?? frame.src);
		queueScrollRestore(scrollState, url);
		options?.onReload?.();
		// oxlint-disable-next-line lucid/comments -- assignment is what triggers the reload
		// Assigning the same URL navigates the frame again.
		frame.src = url;
	};

	const noteShown = (revision: number) => {
		latestRevision = revision;
		shownAt = [
			...shownAt.slice(-(SHOWN_HISTORY - 1)),
			{ revision, at: Date.now() },
		];
	};
	const revisionLoadedAt = (loadedAt: number) =>
		shownAt.findLast((entry) => entry.at <= loadedAt)?.revision ?? null;

	const show = (revision: number) => {
		noteShown(revision);
		if (page.state === "loading" || typing) {
			pendingRevision = revision;
			return;
		}
		if (page.state === "ready" && page.updates && getFrameOrigin()) {
			postToRuntime({ type: "update", revision });
			return;
		}
		void reload();
	};

	const postToRuntime = (
		message: PreviewMessagePayload<PreviewBuilderMessages>,
	) => {
		const frameOrigin = getFrameOrigin();
		const frameWindow = frame?.contentWindow;
		if (page.state !== "ready" || !frameOrigin || !frameWindow) return;
		frameWindow.postMessage(createPreviewMessage(message), frameOrigin);
	};

	const showPending = () => {
		if (pendingRevision === null) return;
		const revision = pendingRevision;
		pendingRevision = null;
		show(revision);
	};

	const onFrameLoad = () => {
		if (page.state !== "loading") return;
		clearReadyGrace();
		readyGrace = window.setTimeout(() => {
			readyGrace = undefined;
			if (page.state !== "loading") return;
			page = { state: "static" };
			if (frame) reportStatic(getPageKey(frame.src));
			showPending();
			flushAwaitingPage();
		}, READY_GRACE_MS);
	};

	const messageHandlers: PreviewMessageHandlers<PreviewPageMessages> = {
		ready: (message) => {
			clearReadyGrace();
			const loaded = page.state !== "ready";
			page = { state: "ready", updates: message.updates };
			postToRuntime({ type: "connect" });
			if (pendingRestore) {
				postToRuntime({ type: "restoreScroll", state: pendingRestore });
				queueScrollRestore(null);
			}
			if (editing) postToRuntime({ type: "editMode", editing });
			if (dragged) postToRuntime({ type: "dragged", ...dragged });
			if (highlighted) {
				postToRuntime({ type: "highlight", target: highlighted });
			}
			highlighted = null;
			if (
				loaded &&
				pendingRevision === null &&
				revisionLoadedAt(message.loadedAt) !== latestRevision
			) {
				show(latestRevision);
			} else {
				showPending();
			}
			if (loaded) {
				flushAwaitingPage();
				options?.onPageChange?.();
			}
		},
		unload: () => expectLoad(),
		scrollState: (message) => {
			if (message.requestId === pendingCapture?.requestId) {
				clearCapture(message.state);
			}
		},
		markup: (message) => settleMarkup(message.requestId, message.html),
		rendered: () => options?.onPageChange?.(),
		focus: (message) => {
			options?.onDeselect?.();
			options?.onFocusField?.(message.target);
		},
		deselect: () => options?.onDeselect?.(),
		move: (message) =>
			options?.onMove?.(message.target, message.place, message.anchor),
		hover: (message) => {
			if (editing) options?.onHover?.(message.hover);
		},
		navigationLocked: (message) => {
			const href =
				message.href && new URL(message.href).origin === getFrameOrigin()
					? message.href
					: null;
			options?.onNavigationLocked?.(href);
		},
		edit: (message) => {
			if (editing?.editable && !typing) {
				options?.onEdit?.(message.target, message.text);
			}
		},
		inlineInput: (message) => {
			if (typing && isSamePreviewTarget(typing, message.target)) {
				options?.onInlineInput?.(message.target, message.value);
			}
		},
		inlineEnd: (message) => {
			if (!typing || !isSamePreviewTarget(typing, message.target)) return;
			endTyping(message.canceled);
			showPending();
		},
	};

	const onMessage = (event: MessageEvent<unknown>) => {
		const frameOrigin = getFrameOrigin();
		if (
			frameOrigin &&
			event.source === frame?.contentWindow &&
			event.origin === frameOrigin &&
			isPreviewPageMessage(event.data)
		) {
			handlePreviewMessage(event.data, messageHandlers);
		}
	};

	window.addEventListener("message", onMessage);

	return {
		/** Sets the iframe used by the bridge. */
		setFrame: (element: HTMLIFrameElement) => {
			frame?.removeEventListener("load", onFrameLoad);
			frame = element;
			frame.addEventListener("load", onFrameLoad);
		},
		captureScroll,
		captureMarkup,
		queueScrollRestore,
		show,
		/** Turns edit mode on for a document, or off with null, now and on every page the frame loads. */
		setEditing: (next: PreviewEditing | null) => {
			editing = next;
			postToRuntime({ type: "editMode", editing });
			if (!next) options?.onHover?.(null);
		},
		/** Points out a field, item or brick on the page, once its runtime is ready. */
		highlight: (target: PreviewTarget) => {
			if (page.state === "ready") postToRuntime({ type: "highlight", target });
			else highlighted = target;
		},
		/** Shows a fields-column drag in the preview; null ends it. */
		setDragged: (next: PreviewDragged | null) => {
			dragged = next;
			postToRuntime({
				type: "dragged",
				target: next?.target ?? null,
				landing: next?.landing ?? null,
			});
		},
		/** Tells the page the builder is zooming it out or back in, so it keeps what's dragged or selected in place. */
		setZooming: (zooming: boolean) => {
			postToRuntime({ type: "zoom", zooming });
		},
		/** Asks the page to edit its selected field, as clicking it again would. */
		editSelected: (target: PreviewTarget) => {
			postToRuntime({ type: "editSelected", target });
		},
		/**
		 * Starts typing a field's text where the page shows it, holding updates until it ends.
		 * Returns false when the page's runtime isn't there to do it.
		 */
		startInline: (
			target: PreviewTarget,
			props: { multiline: boolean; clear: boolean },
		) => {
			if (page.state !== "ready" || typing) return false;
			typing = target;
			frame?.focus({ preventScroll: true });
			postToRuntime({
				type: "inlineStart",
				target,
				...props,
			});
			return true;
		},
		/** Drags a brick or item to a point in the page's viewport, which shows where it would land. */
		drag: (target: PreviewTarget, point: { x: number; y: number }) => {
			postToRuntime({ type: "drag", target, ...point });
		},
		/** Ends a drag, moving what was dragged when `drop` is true. */
		endDrag: (drop: boolean) => {
			postToRuntime({ type: "dragEnd", drop });
		},
		/** Prepares for the frame loading a new preview URL at `revision`, dropping updates meant for the old one. */
		expectLoad: (revision: number) => {
			pendingRevision = null;
			shownAt = [];
			noteShown(revision);
			expectLoad();
		},
		/** Removes listeners, timeouts, and iframe references. */
		cleanup: () => {
			endTyping(false);
			window.removeEventListener("message", onMessage);
			frame?.removeEventListener("load", onFrameLoad);
			clearCapture();
			for (const requestId of [...pendingMarkup.keys()]) {
				settleMarkup(requestId, null);
			}
			clearReadyGrace();
			queueScrollRestore(null);
			pendingRevision = null;
			frame = null;
			flushAwaitingPage();
		},
	};
};

/** The builder's side of the preview protocol, for one frame. */
export type PreviewBridge = ReturnType<typeof createPreviewBridge>;
