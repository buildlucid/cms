import type { Editor } from "@tiptap/core";
import { createSignal } from "solid-js";
import type { LinkModalState, RichTextLinkUpdate } from "./parts/LinkModal";
import type { RichTextOptions } from "./types";

type LinkAttributes = {
	href?: string;
	target?: string | null;
	kind?: "external" | "document";
	collectionKey?: string;
	documentId?: number;
};

/**
 * Drives `LinkModal` for an editor. `open` fills the modal from the selection,
 * or the whole link under the caret, and its callbacks write the result back.
 */
const useLinkModal = (config: {
	editor: () => Editor;
	options?: () => RichTextOptions | undefined;
}) => {
	// ----------------------------------------
	// State & Hooks
	const [isOpen, setIsOpen] = createSignal(false);
	const [initial, setInitial] = createSignal<
		Omit<LinkModalState, "open" | "setOpen">
	>({
		initialLabel: "",
		initialUrl: "",
		initialKind: "external",
		initialOpenInNewTab: false,
		canRemove: false,
	});
	let range: { from: number; to: number } | undefined;

	// ----------------------------------------
	// Functions
	const open = () => {
		const editor = config.editor();
		const activeLink = editor.isActive("link");
		if (activeLink) {
			editor.commands.extendMarkRange("link");
		}
		const { from, to } = editor.state.selection;
		const attrs: LinkAttributes = editor.getAttributes("link");
		range = { from, to };
		setInitial({
			initialLabel: editor.state.doc.textBetween(from, to, " "),
			initialUrl: attrs.href ?? "",
			initialKind: attrs.kind === "document" ? "document" : "external",
			initialDocument:
				typeof attrs.collectionKey === "string" &&
				typeof attrs.documentId === "number"
					? config
							.options?.()
							?.references?.document?.(attrs.collectionKey, attrs.documentId)
					: undefined,
			initialOpenInNewTab: attrs.target === "_blank",
			canRemove: activeLink,
		});
		setIsOpen(true);
	};
	/** Selects the captured text again once the modal has handed focus back. */
	const chainAtLink = () => {
		let chain = config.editor().chain();
		if (range) chain = chain.setTextSelection(range);
		return chain.focus().extendMarkRange("link");
	};
	const remove = () => {
		setIsOpen(false);
		requestAnimationFrame(() => chainAtLink().unsetLink().run());
	};
	const update = (values: RichTextLinkUpdate) => {
		setIsOpen(false);

		requestAnimationFrame(() => {
			const chain = chainAtLink();
			const target = values.openInNewTab ? "_blank" : null;
			const rel = values.openInNewTab ? "noopener noreferrer" : null;
			const attrs =
				values.kind === "document"
					? {
							kind: values.kind,
							href: null,
							collectionKey: values.document.collectionKey,
							documentId: values.document.id,
							target,
							rel,
						}
					: {
							kind: values.kind,
							href: values.url,
							collectionKey: null,
							documentId: null,
							target,
							rel,
						};

			//* Changing only the destination should keep the formatting of the selected text.
			if (
				range &&
				range.from !== range.to &&
				values.label === initial().initialLabel
			) {
				chain.setMark("link", attrs).run();
				return;
			}
			chain
				.insertContent({
					type: "text",
					text: values.label,
					marks: [{ type: "link", attrs }],
				})
				.run();
		});
	};

	// ----------------------------------------
	// Return
	return {
		isOpen,
		open,
		state: (): LinkModalState => ({
			...initial(),
			open: isOpen(),
			setOpen: setIsOpen,
		}),
		callbacks: { onUpdate: update, onRemove: remove },
	};
};

export default useLinkModal;
