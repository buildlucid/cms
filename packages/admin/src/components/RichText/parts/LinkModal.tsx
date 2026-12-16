import type { DocumentRef } from "@types";
import { TbOutlineFileText, TbOutlineUnlink } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	Show,
	useContext,
} from "solid-js";
import Button from "@/components/Button/Button";
import Input from "@/components/Input/Input";
import Modal from "@/components/Modal/Modal";
import PickerActions from "@/components/PickerField/parts/PickerActions";
import PickerField from "@/components/PickerField/PickerField";
import Switch from "@/components/Switch/Switch";
import Tabs, { type TabsItem } from "@/components/Tabs/Tabs";
import { LayerContext } from "@/hooks/useLayer/useLayer";
import T from "@/translations";
import type { RichTextOptions } from "../types";

export type RichTextLinkUpdate =
	| {
			kind: "external";
			label: string;
			url: string;
			openInNewTab: boolean;
	  }
	| {
			kind: "document";
			label: string;
			document: Pick<DocumentRef, "collectionKey" | "id">;
			openInNewTab: boolean;
	  };

export type LinkModalState = {
	open: boolean;
	setOpen: (open: boolean) => void;
	initialLabel: string;
	initialUrl: string;
	initialKind: "external" | "document";
	initialDocument?: DocumentRef;
	initialOpenInNewTab: boolean;
	canRemove: boolean;
};

const LinkModal: Component<{
	state: LinkModalState;
	options?: RichTextOptions;
	/** Offers opening in a new tab. Off for Markdown, which cannot store it. @default true */
	newTab?: boolean;
	callbacks: {
		onUpdate: (values: RichTextLinkUpdate) => void;
		onRemove: () => void;
	};
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const id = createUniqueId();
	const [label, setLabel] = createSignal("");
	const [url, setUrl] = createSignal("");
	const [kind, setKind] = createSignal<"external" | "document">("external");
	const [documentRef, setDocumentRef] = createSignal<DocumentRef>();
	const [openInNewTab, setOpenInNewTab] = createSignal(false);
	const parentLayer = useContext(LayerContext);

	// ----------------------------------------
	// Memos
	const modalLayer = createMemo(
		() =>
			props.options?.linkModalZIndex ?? (parentLayer ? parentLayer() + 20 : 70),
	);
	const internalLinkCollectionKeys = createMemo(
		() => props.options?.internalLinkCollectionKeys ?? [],
	);
	const externalEnabled = createMemo(
		() => props.options?.links?.external !== false,
	);
	const internalEnabled = createMemo(
		() => internalLinkCollectionKeys().length > 0,
	);
	const linkKindTabs = createMemo<TabsItem<RichTextLinkUpdate["kind"]>[]>(
		() => [
			{
				value: "external",
				label: T()("editor.rich.text.link.external"),
			},
			{
				value: "document",
				label: T()("editor.rich.text.link.document"),
			},
		],
	);
	const selectedDocumentLabel = createMemo(() => {
		const document = documentRef();
		if (!document) return "";

		const routeLabel = document.route?.label;
		const resolvedLabel =
			typeof routeLabel === "string"
				? routeLabel
				: ((props.options?.locale
						? routeLabel?.[props.options.locale]
						: undefined) ??
					Object.values(routeLabel ?? {}).find(
						(value): value is string => typeof value === "string",
					));

		return (
			resolvedLabel ||
			T()("editor.rich.text.document.fallback", {
				collection: document.collectionKey,
				id: document.id,
			})
		);
	});
	const selectedDocumentPath = createMemo(() => {
		const document = documentRef();
		if (!document) return "";

		const routePath = document.route?.path;
		if (typeof routePath === "string") return routePath;
		return (
			(props.options?.locale ? routePath?.[props.options.locale] : undefined) ??
			Object.values(routePath ?? {}).find(
				(value): value is string => typeof value === "string",
			) ??
			""
		);
	});

	// ----------------------------------------
	// Functions
	const closeModal = () => props.state.setOpen(false);
	const selectDocument = () => {
		props.options?.callbacks?.selectDocument?.({
			collectionKeys: internalLinkCollectionKeys(),
			current: documentRef(),
			zIndex: modalLayer() + 20,
			onSelect: setDocumentRef,
		});
	};
	const canSubmit = () =>
		kind() === "document" ? !!selectedDocumentPath() : !!url().trim();
	const updateLink = () => {
		if (!canSubmit()) return;
		const text =
			label() === props.state.initialLabel
				? label()
				: label().trim() || props.state.initialLabel;
		if (kind() === "document") {
			const document = documentRef();
			if (!document) return;
			props.callbacks.onUpdate({
				kind: "document",
				label: text || selectedDocumentLabel(),
				document,
				openInNewTab: openInNewTab(),
			});
			return;
		}
		props.callbacks.onUpdate({
			kind: "external",
			label: text || url().trim(),
			url: url().trim(),
			openInNewTab: openInNewTab(),
		});
	};

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.state.open,
		(open) => {
			if (!open) return;
			setLabel(props.state.initialLabel);
			setUrl(props.state.initialUrl);
			setDocumentRef(props.state.initialDocument);
			setOpenInNewTab(props.state.initialOpenInNewTab);
			const initialKind =
				props.state.initialKind === "document" && internalEnabled()
					? "document"
					: externalEnabled()
						? "external"
						: "document";
			setKind(initialKind);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Modal.Root
			open={props.state.open}
			onOpenChange={closeModal}
			zIndex={modalLayer()}
			size="sm"
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					event.stopPropagation();
					updateLink();
				}}
			>
				<Modal.Header>
					<Modal.Title>
						{props.state.canRemove
							? T()("selectors.link.edit")
							: T()("selectors.link")}
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					<div class="flex flex-col gap-3">
						<Show when={externalEnabled() && internalEnabled()}>
							<Tabs.Root
								items={linkKindTabs()}
								value={kind()}
								onChange={setKind}
								stretch
								label={T()("editor.rich.text.link.destination")}
							/>
						</Show>
						<Show when={kind() === "external"}>
							<Input
								id={`${id}-url`}
								value={url()}
								onChange={setUrl}
								name="url"
								type="text"
								inputmode="url"
								spellcheck={false}
								autocapitalize="none"
								label={T()("common.url")}
								required
							/>
						</Show>
						<Show when={kind() === "document"}>
							<PickerField
								id={`${id}-document`}
								copy={{ label: T()("common.document") }}
								required
								empty={!documentRef()}
								icon={TbOutlineFileText}
								selectLabel={T()("documents.select.action")}
								onSelect={selectDocument}
								errors={
									documentRef() && !selectedDocumentPath()
										? { message: T()("editor.rich.text.link.document.no.url") }
										: undefined
								}
							>
								<Show when={documentRef()}>
									<div class="group/actions flex min-w-0 items-center gap-2 rounded-md border border-border bg-input p-2">
										<div class="min-w-0 flex-1 ps-1">
											<p
												class="truncate text-sm font-medium text-title"
												title={selectedDocumentLabel()}
											>
												{selectedDocumentLabel()}
											</p>
											<Show when={selectedDocumentPath()}>
												<p
													class="truncate text-xs text-muted"
													title={selectedDocumentPath()}
												>
													{selectedDocumentPath()}
												</p>
											</Show>
										</div>
										<PickerActions
											onEdit={selectDocument}
											onRemove={() => setDocumentRef(undefined)}
										/>
									</div>
								</Show>
							</PickerField>
						</Show>

						<Input
							id={`${id}-label`}
							value={label()}
							onChange={setLabel}
							name="label"
							type="text"
							label={T()("selectors.link.text")}
							placeholder={
								props.state.initialLabel ||
								(kind() === "external" ? url().trim() : selectedDocumentLabel())
							}
						/>

						<Show when={props.newTab !== false}>
							<Switch
								id={`${id}-new-tab`}
								value={openInNewTab()}
								onChange={setOpenInNewTab}
								name="open_in_new_tab"
								label={T()("common.open.in.new.tab")}
								trueLabel={T()("common.yes")}
								falseLabel={T()("common.no")}
							/>
						</Show>
					</div>
				</Modal.Body>
				<Modal.Footer>
					<Show when={props.state.canRemove}>
						<Button
							type="button"
							variant="danger-ghost"
							size="sm"
							tooltip={T()("editor.rich.text.link.remove")}
							aria-label={T()("editor.rich.text.link.remove")}
							onClick={props.callbacks.onRemove}
						>
							<TbOutlineUnlink size={15} aria-hidden="true" />
							<span class="hidden @min-[20rem]/footer:inline">
								{T()("editor.rich.text.link.remove")}
							</span>
						</Button>
					</Show>
					<Modal.Actions>
						<Button type="button" variant="outline" onClick={closeModal}>
							{T()("common.cancel")}
						</Button>
						<Button type="submit" disabled={!canSubmit()}>
							{props.state.canRemove
								? T()("common.save")
								: T()("selectors.link")}
						</Button>
					</Modal.Actions>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
};

export default LinkModal;
