import { Dynamic } from "@solidjs/web";
import type { Media } from "@types";
import {
	TbOutlineFile,
	TbOutlineFileMusic,
	TbOutlineFileText,
	TbOutlineFileZip,
	TbOutlineMovie,
	TbOutlinePhoto,
} from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import Image from "@/components/Image/Image";
import { previewMedia } from "@/utils/media-preview";
import mediaUrl from "@/utils/media-url";

export const mediaTypeIcons = {
	image: TbOutlinePhoto,
	video: TbOutlineMovie,
	audio: TbOutlineFileMusic,
	document: TbOutlineFileText,
	archive: TbOutlineFileZip,
	unknown: TbOutlineFile,
};

/** A compact thumbnail or file type icon beside a visible file name. */
const MediaIcon: Component<{ media: Media }> = (props) => {
	// ----------------------------------------
	// Memos
	const preview = createMemo(() => {
		const media = props.media;
		if (media.status !== "ready") return;
		if (media.type === "image") return previewMedia(media);
		if (media.type === "video") return media.poster;
	});

	// ----------------------------------------
	// Render
	return (
		<span
			class="grid size-6 shrink-0 grid-cols-1 grid-rows-1 overflow-hidden rounded-sm border border-border bg-card text-icon"
			aria-hidden="true"
		>
			<Show
				when={preview()}
				fallback={
					<Dynamic
						component={mediaTypeIcons[props.media.type]}
						size={14}
						class="place-self-center"
					/>
				}
			>
				{(image) => (
					<Image
						src={mediaUrl(image(), "thumbnail-small")}
						alt=""
						loading="lazy"
					/>
				)}
			</Show>
		</span>
	);
};

export default MediaIcon;
