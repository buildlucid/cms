import { encode } from "blurhash";
import { FastAverageColor } from "fast-average-color";

export interface ImageMeta {
	width: number;
	height: number;
	blurHash: string;
	averageColor: string;
	base64: string | null;
	isDark: boolean;
	isLight: boolean;
}

export interface VideoMeta {
	width: number;
	height: number;
	duration: number | null;
}

export interface AudioMeta {
	duration: number | null;
}

const mediaMetadataTimeout = 10000;

const readTimedMediaMeta = async <T>(props: {
	file: File;
	type: "audio" | "video";
	format: (element: HTMLMediaElement) => T | null;
}): Promise<T | null> => {
	if (!props.file.type.startsWith(`${props.type}/`)) return null;
	const url = URL.createObjectURL(props.file);
	const element = document.createElement(props.type);
	element.preload = "metadata";
	element.src = url;

	try {
		await new Promise<void>((resolve, reject) => {
			const timeout = window.setTimeout(() => {
				cleanup();
				reject(new Error(`Timed out reading ${props.type} metadata.`));
			}, mediaMetadataTimeout);
			const cleanup = () => {
				window.clearTimeout(timeout);
				element.removeEventListener("loadedmetadata", onLoaded);
				element.removeEventListener("error", onError);
			};
			const onLoaded = () => {
				cleanup();
				resolve();
			};
			const onError = () => {
				cleanup();
				reject(new Error(`Unable to read ${props.type} metadata.`));
			};

			element.addEventListener("loadedmetadata", onLoaded, { once: true });
			element.addEventListener("error", onError, { once: true });
			element.load();
		});

		return props.format(element);
	} catch (error) {
		console.warn(`Error extracting ${props.type} metadata:`, error);
		return null;
	} finally {
		element.removeAttribute("src");
		element.load();
		URL.revokeObjectURL(url);
	}
};

const formatDuration = (media: HTMLMediaElement) =>
	Number.isFinite(media.duration) && media.duration >= 0
		? media.duration
		: null;

/** Reads portable video metadata without loading the whole file into memory. */
export const getVideoMeta = async (file: File): Promise<VideoMeta | null> =>
	readTimedMediaMeta({
		file,
		type: "video",
		format: (element) => {
			const video = element as HTMLVideoElement;
			if (video.videoWidth <= 0 || video.videoHeight <= 0) return null;

			return {
				width: video.videoWidth,
				height: video.videoHeight,
				duration: formatDuration(video),
			};
		},
	});

/** Reads portable audio duration without loading the whole file into memory. */
export const getAudioMeta = async (file: File): Promise<AudioMeta | null> =>
	readTimedMediaMeta({
		file,
		type: "audio",
		format: (audio) => ({ duration: formatDuration(audio) }),
	});

const loadImage = async (file: File) => {
	const image = new Image();
	const url = URL.createObjectURL(file);
	try {
		await new Promise<void>((resolve, reject) => {
			image.onload = () => resolve();
			image.onerror = () => reject(new Error("Failed to load image"));
			image.src = url;
		});
		return image;
	} finally {
		URL.revokeObjectURL(url);
	}
};

const drawScaled = (
	source: HTMLImageElement | HTMLCanvasElement,
	scale: number,
) => {
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(source.width * scale));
	canvas.height = Math.max(1, Math.round(source.height * scale));

	const context = canvas.getContext("2d");
	if (!context) throw new Error("Could not get canvas context");
	context.drawImage(source, 0, 0, canvas.width, canvas.height);
	return { canvas, context };
};

const generateBase64Placeholder = async (
	source: HTMLCanvasElement,
): Promise<string | null> => {
	try {
		const maxSide = 10;
		const { canvas } = drawScaled(
			source,
			maxSide / Math.max(source.width, source.height),
		);
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, "image/webp", 0.5);
		});
		if (blob?.type !== "image/webp") return null;

		return await new Promise<string>((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob);
		});
	} catch (error) {
		console.warn("Error generating base64 image placeholder:", error);
		return null;
	}
};

/** Reads an image's size, colors and placeholders, from a small copy so that large photos stay quick. */
export const getImageMeta = async (file: File): Promise<ImageMeta | null> => {
	if (!file.type.startsWith("image/")) return null;

	try {
		const image = await loadImage(file);
		const sampleWidth = 64;
		const { canvas, context } = drawScaled(image, sampleWidth / image.width);
		const sample = context.getImageData(0, 0, canvas.width, canvas.height);
		const color = await new FastAverageColor().getColorAsync(canvas);

		return {
			width: image.width,
			height: image.height,
			blurHash: encode(sample.data, canvas.width, canvas.height, 4, 4),
			averageColor: color.rgba,
			base64: await generateBase64Placeholder(canvas),
			isDark: color.isDark,
			isLight: color.isLight,
		};
	} catch (error) {
		console.error("Error extracting image metadata:", error);
		return null;
	}
};
