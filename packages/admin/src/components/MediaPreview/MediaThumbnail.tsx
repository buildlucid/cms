import type { Media } from "@types";
import classNames from "classnames";
import type { Component } from "solid-js";
import AspectRatio from "@/components/AspectRatio/AspectRatio";
import helpers from "@/utils/helpers";
import { previewMedia } from "@/utils/media-preview";
import MediaPreview from "./MediaPreview";

/** Library and picker cards show the whole image or video poster at the same scale. */
const MediaThumbnail: Component<{
	media: Media;
	title: string;
	contentLocale?: string;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const hasImage = () =>
		props.media.type === "image" ||
		(props.media.type === "video" && props.media.poster);

	// ----------------------------------------
	// Render
	return (
		<AspectRatio
			ratio="4:3"
			contentClass={classNames("overflow-hidden z-0 bg-card-hover", {
				"rectangle-background": hasImage(),
			})}
		>
			<MediaPreview
				media={{
					status: props.media.status,
					type: props.media.type,
					url: previewMedia(props.media).url,
					delivery: previewMedia(props.media).delivery,
					sources:
						props.media.type === "video" ? props.media.sources : undefined,
					poster: props.media.type === "video" ? props.media.poster : undefined,
					mimeType: props.media.meta.mimeType,
				}}
				alt={
					(props.media.type === "image" &&
						helpers.getTranslation(props.media.alt, props.contentLocale)) ||
					props.title
				}
				imageFit={hasImage() ? "contain" : undefined}
			/>
		</AspectRatio>
	);
};

export default MediaThumbnail;
