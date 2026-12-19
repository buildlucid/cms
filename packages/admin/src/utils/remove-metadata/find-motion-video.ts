import { startsWith, toView } from "./bytes";
import type { SamsungBlock } from "./samsung-trailer";
import type { ReadBytes } from "./types";

const MICRO_VIDEO_OFFSET = /GCamera:MicroVideoOffset(?:\s*=\s*["']|>)\s*(\d+)/;
const LIST_ITEM = /<rdf:li\b[\s\S]*?<\/rdf:li>/g;
const MOTION_PHOTO_SEMANTIC = /Item:Semantic(?:\s*=\s*["']|>)\s*MotionPhoto\b/;
const ITEM_LENGTH = /Item:Length(?:\s*=\s*["']|>)\s*(\d+)/;
const SAMSUNG_VIDEO_BLOCK = 0x0a30;
const SAMSUNG_VIDEO_POINTER = "mpv2";

const findGoogleVideos = (xmp: string, size: number): number[] => {
	const item = [...xmp.matchAll(LIST_ITEM)].find(([text]) =>
		MOTION_PHOTO_SEMANTIC.test(text),
	);
	const lengths = [
		item?.[0].match(ITEM_LENGTH)?.[1],
		xmp.match(MICRO_VIDEO_OFFSET)?.[1],
	];
	return lengths.flatMap((length) =>
		length === undefined ? [] : [size - Number(length)],
	);
};

const findSamsungVideo = async (read: ReadBytes, samsung: SamsungBlock[]) => {
	const video = samsung.find((block) => block.type === SAMSUNG_VIDEO_BLOCK);
	if (!video || video.end - video.start !== 12) return video?.start ?? null;

	const pointer = await read(video.start, 12);
	return startsWith(pointer, SAMSUNG_VIDEO_POINTER)
		? toView(pointer).getUint32(4)
		: video.start;
};

/** Returns the first candidate with an `ftyp` header, checking Google XMP before Samsung's trailer. */
const findMotionVideo = async (
	read: ReadBytes,
	size: number,
	xmp: string,
	samsung: SamsungBlock[],
): Promise<number | null> => {
	const candidates = [
		...findGoogleVideos(xmp, size),
		await findSamsungVideo(read, samsung),
	];
	for (const start of candidates) {
		if (start === null || start <= 0 || start + 8 > size) continue;
		if (startsWith(await read(start, 8), "ftyp", 4)) return start;
	}

	return null;
};

export default findMotionVideo;
