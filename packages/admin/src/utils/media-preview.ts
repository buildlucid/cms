import type { Media, ProfilePicture } from "@types";
import themeStore from "@/store/themeStore/themeStore";

/** Uses the admin's chosen theme for previews, leaving the original URL for copy and download. */
export const previewMedia = (media: Media | ProfilePicture) => {
	if (
		media.type === "image" &&
		"darkVariant" in media &&
		media.darkVariant?.status === "ready" &&
		themeStore.resolved() === "dark"
	) {
		return media.darkVariant;
	}
	return media;
};

/** Processing of an attached file can finish after the parent. */
export const mediaProcessing = (media: Media) =>
	media.status === "processing" ||
	(media.type === "image" && media.darkVariant?.status === "processing") ||
	(media.type === "video" && media.poster?.status === "processing");
