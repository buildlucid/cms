import type { JSX } from "@solidjs/web";
import type { Media, ProfilePicture } from "@types";
import {
	TbOutlineFile,
	TbOutlineZoomIn,
	TbOutlineZoomOut,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	createUniqueId,
	Show,
} from "solid-js";
import Copy from "@/components/Copy/Copy";
import MediaPreview from "@/components/MediaPreview/MediaPreview";
import Pill from "@/components/Pill/Pill";
import ReferenceRow, {
	type ReferenceRowState,
} from "@/components/ReferenceField/parts/ReferenceRow";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import T from "@/translations";
import helpers from "@/utils/helpers";
import { mediaFileDetails } from "@/utils/media-file-details";
import { previewMedia } from "@/utils/media-preview";

interface MediaPreviewRowProps {
	media: Media | ProfilePicture;
	row?: ReferenceRowState;
	actions?: JSX.Element;
}

const MediaPreviewRow: Component<MediaPreviewRowProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const { contentLocale } = useDocumentLocalization();
	const labelId = createUniqueId();
	const [expanded, setExpanded] = createSignal(false);

	// -------------------------------
	// Memos
	const alt = createMemo(() =>
		props.media.type === "image"
			? helpers.getTranslation(props.media.alt, contentLocale())
			: null,
	);
	const title = createMemo(
		() =>
			helpers.getTranslation(props.media.title, contentLocale()) ||
			alt() ||
			helpers.formatFileNameTitle(props.media.fileName) ||
			props.media.key ||
			T()("empty.states.translation"),
	);
	const details = createMemo(() => mediaFileDetails(props.media.meta));
	const deleted = () => "isDeleted" in props.media && props.media.isDeleted;
	const privateFile = () =>
		"public" in props.media && props.media.public === false;
	const preview = createMemo(() => ({
		status: props.media.status ?? "ready",
		url: previewMedia(props.media).url,
		type: props.media.type,
		delivery: previewMedia(props.media).delivery,
		mimeType: props.media.meta.mimeType,
		sources: props.media.type === "video" ? props.media.sources : undefined,
		poster: props.media.type === "video" ? props.media.poster : undefined,
	}));

	// -------------------------------
	// Render
	return (
		<ReferenceRow
			row={props.row}
			footer={
				<>
					<Show
						when={deleted() || privateFile() || preview().status !== "ready"}
					>
						<div class="flex flex-wrap gap-1.5 px-2 pb-2 text-xs text-muted">
							<Show when={deleted()}>
								<Pill
									variant="danger"
									tooltip={T()("common.status.deleted.tooltip")}
								>
									{T()("common.status.deleted")}
								</Pill>
							</Show>
							<Show when={privateFile()}>
								<Pill
									variant="danger"
									tooltip={T()("media.visibility.private.tooltip")}
								>
									{T()("common.private")}
								</Pill>
							</Show>
							<Show when={preview().status === "processing"}>
								{T()("media.status.processing.description")}
							</Show>
							<Show when={preview().status === "failed"}>
								{T()("media.status.failed.description")}
							</Show>
						</div>
					</Show>
					<Show when={expanded()}>
						<div class="space-y-2 border-t border-border p-2">
							<Show when={preview().status === "ready"}>
								<div class="relative flex h-56 items-center justify-center overflow-hidden rounded bg-background *:size-full">
									<MediaPreview
										media={preview()}
										alt={alt() || title()}
										richPreview={true}
										imageFit="contain"
										preset="thumbnail-medium"
									/>
								</div>
							</Show>
							<div class="flex items-center justify-between gap-2">
								<div class="min-w-0">
									<Copy.Button
										label={props.media.key}
										value={props.media.url}
									/>
									<p class="mt-0.5 break-words text-xs text-muted">
										{props.media.meta.mimeType}
									</p>
								</div>
							</div>
						</div>
					</Show>
				</>
			}
		>
			<button
				type="button"
				aria-labelledby={labelId}
				aria-expanded={expanded() ? "true" : "false"}
				title={title()}
				class="group/preview focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded text-start"
				onClick={() => setExpanded(!expanded())}
			>
				<span class="pointer-events-none relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded bg-background *:size-full @xs:w-[3.75rem]">
					<Show
						when={preview().status === "ready"}
						fallback={<TbOutlineFile size={20} class="text-icon" />}
					>
						<MediaPreview
							media={preview()}
							alt={alt() || title()}
							imageFit="cover"
						/>
					</Show>
					<span
						aria-hidden="true"
						class="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition-opacity group-hover/preview:opacity-100 group-focus-visible/preview:opacity-100"
					>
						<Show when={expanded()} fallback={<TbOutlineZoomIn size={18} />}>
							<TbOutlineZoomOut size={18} />
						</Show>
					</span>
				</span>
				<span id={labelId} class="min-w-0">
					<span class="sr-only">{T()("common.preview")} </span>
					<span class="line-clamp-2 wrap-anywhere text-sm font-medium text-title">
						{title()}
					</span>
					<span class="block truncate text-xs text-muted">
						{details().summary}
						<Show when={details().dimensions}> · {details().dimensions}</Show>
					</span>
				</span>
			</button>
			{props.actions}
		</ReferenceRow>
	);
};
export default MediaPreviewRow;
