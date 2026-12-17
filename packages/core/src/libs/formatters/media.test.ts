import { expect, test } from "vitest";
import type { ServiceContext } from "../../utils/services/types.js";
import passthroughMediaDeliveryAdapter from "../media-delivery/adapters/passthrough.js";
import combineMediaDelivery from "../media-delivery/combine-delivery.js";
import type { ResolvedMediaStorageAdapter } from "../media-storage/types.js";
import mediaFormatter, { type MediaPropsT } from "./media.js";

const video: MediaPropsT = {
	id: 1,
	uid: "123e4567-e89b-12d3-a456-426614174000",
	key: "video-id",
	status: "ready",
	storage_adapter_key: "video",
	storage_adapter_data: null,
	public: 1,
	origin: "human",
	type: "video",
	mime_type: "video/mp4",
	file_extension: "mp4",
	file_name: "clip.mp4",
	file_size: 10,
	width: 1920,
	height: 1080,
	duration: 3,
	blur_hash: null,
	average_color: null,
	is_dark: null,
	is_light: null,
	e_tag: null,
	created_at: null,
	updated_at: null,
	folder_id: null,
	owner_user_id: null,
	is_system: 0,
	is_deleted: 0,
	deleted_at: null,
	deleted_by: null,
};

//* a video platform that gives its own playlist URL and a signed one through Lucid
const delivery = combineMediaDelivery(passthroughMediaDeliveryAdapter(), [
	{
		key: "video",
		delivery: {
			resolveFile: () => ({ type: "lucid" }),
			resolveVideo: () => ({
				sources: [
					{
						url: "https://video.example.com/video-id/playlist.m3u8",
						mimeType: "application/x-mpegURL",
						kind: "hls",
					},
					{ source: "hls", mimeType: "application/x-mpegURL", kind: "hls" },
				],
			}),
		},
	} as unknown as ResolvedMediaStorageAdapter,
]);
const options = {
	host: "https://cms.example.com",
	context: { mediaDelivery: delivery } as ServiceContext,
	defaultLocale: null,
	locales: [],
};

test("gives public videos the provider's URLs and its named sources through Lucid", () => {
	const formatted = mediaFormatter.formatSingle({ media: video, options });
	if (formatted.type !== "video") throw new Error("Expected a video");

	expect(formatted.sources.map((source) => source.url)).toEqual([
		"https://video.example.com/video-id/playlist.m3u8",
		"https://cms.example.com/cdn/123e4567-e89b-12d3-a456-426614174000/clip.mp4?source=hls",
	]);
});

test("keeps private videos on sources Lucid checks access to", () => {
	const formatted = mediaFormatter.formatSingle({
		media: { ...video, public: 0 },
		options,
	});
	if (formatted.type !== "video") throw new Error("Expected a video");

	expect(formatted.sources.map((source) => source.url)).toEqual([
		"https://cms.example.com/cdn/123e4567-e89b-12d3-a456-426614174000/clip.mp4?source=hls",
	]);
});

test("only editors see that a poster's origin is locked by a generation", () => {
	const formatted = mediaFormatter.formatSingle({
		media: {
			...video,
			owned_image: [
				{
					...video,
					id: 2,
					type: "image",
					origin: "ai_modified",
					ai_generation_id: 42,
				},
			],
		},
		options,
	});
	expect(formatted).toMatchObject({
		origin: "human",
		poster: { origin: "ai_modified", originLocked: true },
	});
	expect(formatted.originLocked).toBeUndefined();
	const published = mediaFormatter.toPublicMedia(formatted);
	expect(published).toMatchObject({ poster: { origin: "ai_modified" } });
	expect(published).not.toHaveProperty("poster.originLocked");
});

test("a dark image stays unavailable until its active crop is ready", () => {
	const image: MediaPropsT = {
		...video,
		type: "image",
		file_name: "map.png",
		mime_type: "image/png",
		file_extension: "png",
	};
	const crop: MediaPropsT = {
		...image,
		id: 3,
		status: "processing",
		crop_x: 0,
		crop_y: 0,
		crop_width: 0.5,
		crop_height: 0.5,
		crop_rotation: 0,
		crop_skew_x: 0,
		crop_skew_y: 0,
	};
	const formatted = mediaFormatter.formatSingle({
		media: { ...image, owned_image: [{ ...image, id: 2, crop: [crop] }] },
		options,
	});
	expect(formatted).toMatchObject({
		status: "ready",
		darkVariant: { status: "processing", sourceType: "crop" },
	});
});
