import type { Media } from "@types";
import classNames from "classnames";
import {
	TbOutlineCopy,
	TbOutlineCheck,
	TbOutlineMoon,
	TbOutlineSettings,
	TbOutlineUserShield,
} from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import ActionMenu, {
	type ActionMenuItem,
} from "@/components/ActionMenu/ActionMenu";
import AspectRatio from "@/components/AspectRatio/AspectRatio";
import Button from "@/components/Button/Button";
import Checkbox from "@/components/Checkbox/Checkbox";
import SelectionMark from "@/components/Checkbox/parts/SelectionMark";
import { createCopy } from "@/components/Copy/copyValue";
import MediaThumbnail from "@/components/MediaPreview/MediaThumbnail";
import { mediaStatusBorderClass } from "@/components/MediaStatusPreview/MediaStatusPreview";
import T from "@/translations";
import {
	mediaDisplayTitle,
	mediaFileDetails,
} from "@/utils/media-file-details";
import { mediaOriginLabels } from "@/utils/media-origin";

type MediaCardProps = {
	media: Media;
	contentLocale?: string;
	selected: boolean;
	actions: ActionMenuItem[];
} & (
	| { mode: "picker"; disabled?: boolean; onSelect: (range: boolean) => void }
	| {
			mode: "library";
			onSelect?: (range: boolean) => void;
			onOpen: () => void;
			showSelection: boolean;
			ownershipLabel?: string;
	  }
);

export const MediaCardLoading: Component = () => {
	// ----------------------------------
	// Return
	return (
		<li class="min-w-0">
			<AspectRatio ratio="4:3">
				<span class="skeleton block w-full h-full rounded-lg" />
			</AspectRatio>
			<div class="pt-2">
				<span class="skeleton block h-5 w-2/3 mb-0.5" />
				<span class="skeleton block h-4 w-1/2" />
			</div>
		</li>
	);
};

/** A file has the same preview, caption and controls when browsing or choosing it. */
const MediaCard: Component<MediaCardProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	//* The checkbox reports its value without the pointer or key that changed it.
	let extendSelection = false;
	const [copied, copy] = createCopy(() => props.media.url);

	// ----------------------------------------
	// Memos
	const displayTitle = createMemo(() =>
		mediaDisplayTitle(props.media, props.contentLocale),
	);
	const fileDetails = createMemo(() => mediaFileDetails(props.media.meta));
	const ownershipLabel = () =>
		props.mode === "library" ? props.ownershipLabel : undefined;
	const disabled = () => props.mode === "picker" && props.disabled;
	const showSelection = () => props.mode === "picker" || props.showSelection;

	// ----------------------------------------
	// Functions
	const activate = (event: MouseEvent) => {
		if (props.mode === "library" && (!event.shiftKey || !props.onSelect)) {
			props.onOpen();
			return;
		}
		props.onSelect?.(event.shiftKey);
	};

	// ----------------------------------------
	// Render
	return (
		<li
			data-media-card={props.media.id}
			class={classNames(
				"group relative isolate min-w-0 select-none data-dragging:rounded-lg data-dragging:bg-background data-dragging:shadow-overlay data-dragging:ring-2 data-dragging:ring-background",
				{ "cursor-pointer": !disabled() },
			)}
		>
			<div
				class={classNames(
					"relative overflow-hidden rounded-lg border bg-card transition-colors",
					mediaStatusBorderClass(props.media.status),
					{
						"group-hover:border-body/25":
							!disabled() && props.media.status !== "failed",
						"opacity-50": disabled(),
						"ring-2 ring-primary": props.selected,
					},
				)}
			>
				<Show when={props.mode === "library"}>
					<div
						data-no-drag
						class="absolute end-2 top-2 z-30 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
					>
						<Button
							type="button"
							size="xs"
							shape="square"
							variant="outline"
							aria-label={T()("media.copy.url.for", { name: displayTitle() })}
							tooltip={
								copied()
									? T()("toasts.common.copy.to.clipboard.title")
									: `${T()("media.copy.url")} · ${props.media.key}`
							}
							onClick={() => void copy()}
						>
							<Show when={copied()} fallback={<TbOutlineCopy size={14} />}>
								<TbOutlineCheck size={14} />
							</Show>
						</Button>
					</div>
				</Show>
				<Show when={props.onSelect}>
					<div
						data-media-select
						onPointerDown={(event) => {
							extendSelection = event.shiftKey;
						}}

						class={classNames(
							"absolute top-2 start-2 z-30 flex size-7 pointer-coarse:size-8 items-center justify-center rounded-md border border-border bg-card shadow-raised transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100",
							{
								"opacity-0": !showSelection(),
								"pointer-events-none": props.mode === "picker",
							},
						)}
					>
						<Show
							when={props.mode === "library"}
							fallback={<SelectionMark selected={props.selected} />}
						>
							<Checkbox
								id={`media-card-${props.media.id}`}
								value={props.selected}
								onKeyDown={(event) => {
									extendSelection = event.shiftKey;
								}}
								aria-label={T()("common.select.named", {
									name: displayTitle(),
								})}
								onChange={() => {
									props.onSelect?.(extendSelection);
									extendSelection = false;
								}}
							/>
						</Show>
					</div>
				</Show>
				<Show when={ownershipLabel()}>
					{(label) => (
						<span
							class="absolute bottom-2 start-2 z-30 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-icon shadow-raised"
							role="img"
							aria-label={label()}
							title={`${label()}. ${
								props.media.ownership.type === "system"
									? T()("media.ownership.system.description")
									: T()("media.ownership.user.description")
							}`}
						>
							<Show
								when={props.media.ownership.type === "system"}
								fallback={<TbOutlineUserShield size={12} />}
							>
								<TbOutlineSettings size={12} />
							</Show>
						</span>
					)}
				</Show>
				<div
					class={classNames(
						"pointer-events-none absolute end-2 bottom-2 z-30 flex flex-wrap-reverse items-center justify-end gap-1",
						ownershipLabel() ? "start-10" : "start-2",
					)}
				>
					<Show when={props.media.origin !== "human"}>
						<span class="rounded-sm border border-border bg-card px-1.5 py-0.5 text-2xs font-medium text-subtitle shadow-raised">
							{T()(mediaOriginLabels[props.media.origin])}
						</span>
					</Show>
					<Show when={props.media.type === "image" && props.media.darkVariant}>
						<span class="flex size-6 items-center justify-center rounded-full border border-border bg-card text-icon shadow-raised">
							<TbOutlineMoon size={13} aria-hidden="true" />
							<span class="sr-only">{T()("media.dark.available")}</span>
						</span>
					</Show>
					<Show when={props.media.type === "image" && props.media.meta.hdr}>
						<span
							class="pointer-events-auto rounded-sm border border-border bg-card px-1.5 py-0.5 text-2xs font-medium text-subtitle shadow-raised"
							title={T()("media.hdr.description")}
						>
							HDR
						</span>
					</Show>
				</div>
				<MediaThumbnail
					media={props.media}
					title={displayTitle()}
					contentLocale={props.contentLocale}
				/>
			</div>
			{/* Content */}
			<div class="flex items-start gap-1 pt-2 group-data-dragging:px-2">
				<div class="min-w-0 flex-1">
					<h3 class="mb-0.5 text-sm font-medium">
						<button
							data-drag-handle
							disabled={disabled()}
							aria-pressed={
								props.mode === "picker"
									? props.selected
										? "true"
										: "false"
									: undefined
							}
							type="button"
							class="line-clamp-2 w-full rounded-sm text-start font-medium wrap-anywhere text-title focus-ring after:absolute after:inset-0"
							onClick={activate}
							title={displayTitle()}
						>
							{displayTitle()}
						</button>
					</h3>
					<p class="truncate text-xs text-muted">
						{fileDetails().summary}
						<Show when={fileDetails().dimensions}>
							<span class="hidden @3xl/library:inline">
								{" "}
								· {fileDetails().dimensions}
							</span>
						</Show>
					</p>
				</div>
				<ActionMenu
					aria-label={T()("common.actions.options.for", {
						name: displayTitle(),
					})}
					variant="ghost"
					size="xs"
					actions={props.actions}
					placement="bottom-end"
				/>
			</div>
		</li>
	);
};

export default MediaCard;
