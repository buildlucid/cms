import { PassThrough } from "node:stream";
import constants from "../../constants/constants.js";
import type { QueryBuilderWhere } from "../../libs/db/query-builder/index.js";
import {
	splitBodyForProcessing,
	toWebReadable,
} from "../../libs/media-storage/normalize-body.js";
import type { ResolvedMediaStorageAdapter } from "../../libs/media-storage/types.js";
import { ProcessedImagesRepository } from "../../libs/repositories/index.js";
import { createLimiter, createWritePause } from "../../utils/helpers/index.js";
import { createBufferETag, matchesETag } from "../../utils/http/etag.js";
import type { ServiceFn } from "../../utils/services/types.js";
import adjustStorageUsage from "../media/adjust-storage-usage.js";
import deleteFilesAfterCommit from "../media/helpers/delete-files-after-commit.js";
import checkCanStore from "./checks/check-can-store.js";
import getSingleCount from "./get-single-count.js";
import optimizeImage from "./optimize-image.js";
import type {
	ProcessedVariant,
	ProcessImageInput,
	ProcessImageResponse,
} from "./types.js";

const processedImageWrites = createWritePause({
	action: "store a processed image",
	scope: constants.logScopes.lucid,
});
const variantSlots = createLimiter(constants.media.processingConcurrency);

/**
 * Limits concurrent downloads and resizes. Publishes resized bytes to waiting requests before
 * optional storage.
 */
const processVariant: ServiceFn<
	[
		ProcessImageInput & {
			storage: ResolvedMediaStorageAdapter;
			/** Weak ETag from the original, or null to hash the resized bytes. */
			sourceBasedEtag: string | null;
			publish: (variant: ProcessedVariant) => void;
		},
	],
	ProcessImageResponse
> = async (context, data) => {
	const ProcessedImages = new ProcessedImagesRepository(context.db);

	if (data.fileMissing && context.config.media.images.cache.enabled) {
		const abandonedRes = await ProcessedImages.deleteSingle({
			returning: ["file_size"],
			where: [
				{ key: "key", operator: "=", value: data.processKey },
				{
					key: "created_at",
					operator: "<",
					value: new Date(
						Date.now() - constants.media.processedUploadSeconds * 1000,
					).toISOString(),
				},
			],
		});
		if (abandonedRes.data) {
			await adjustStorageUsage(context, {
				delta: abandonedRes.data.file_size * -1,
				min: 0,
			});
		}
	}

	const { mediaRes, resized } = await variantSlots(async () => {
		const mediaRes = await data.storage.stream(context, {
			key: data.key,
		});
		if (mediaRes.error || !mediaRes.data.contentType?.startsWith("image/")) {
			return { mediaRes, resized: undefined };
		}

		const counting = getSingleCount(context, {
			key: data.key,
		});
		const { processingBody, fallbackBody } = splitBodyForProcessing(
			mediaRes.data.body,
		);
		// oxlint-disable-next-line lucid/comments -- unread Node streams can still be sent; Lucid must close the reader
		// the body is only opened once processing reads it, so an unread Node stream can still
		// be sent, and Lucid keeps the reader to close it whatever processing does
		const opened: { reader?: ReadableStreamDefaultReader<Uint8Array> } = {};
		const processingStream = new ReadableStream<Uint8Array>(
			{
				async pull(controller) {
					opened.reader ??= toWebReadable(processingBody).getReader();
					const result = await opened.reader.read();
					if (result.done) controller.close();
					else controller.enqueue(result.value);
				},
				// oxlint-disable-next-line lucid/comments -- not awaited: canceling a tee branch waits for the fallback branch
				// opens the body if processing hadn't, so it's closed and not sent later; not awaited,
				// as canceling a tee branch waits for the fallback branch, used or closed after processing
				cancel: (reason) => {
					opened.reader ??= toWebReadable(processingBody).getReader();
					opened.reader.cancel(reason).catch(() => {});
				},
			},
			{ highWaterMark: 0 },
		);
		const imageRes = await optimizeImage(context, {
			stream: processingStream,
			options: { ...data.options, focalPoint: data.focalPoint ?? undefined },
			hdr: data.hdr,
		});

		return {
			mediaRes,
			resized: {
				processingBody,
				opened,
				fallbackBody,
				imageRes,
				counting,
			},
		};
	});
	if (mediaRes.error) return mediaRes;

	if (!resized) {
		return {
			error: undefined,
			data: {
				key: data.key,
				contentLength: mediaRes.data.contentLength,
				contentType: mediaRes.data.contentType,
				body: mediaRes.data.body,
				etag: mediaRes.data.etag,
			},
		};
	}
	const { processingBody, opened, fallbackBody, imageRes, counting } = resized;

	if (imageRes.error || !imageRes.data || !imageRes.data.processed) {
		const unread = !fallbackBody && opened.reader === undefined;
		if (!unread) {
			(opened.reader ?? toWebReadable(processingBody)).cancel().catch(() => {});
		}

		const body = fallbackBody ?? (unread ? processingBody : null);
		const originalRes = body
			? { error: undefined, data: { ...mediaRes.data, body } }
			: await data.storage.stream(context, { key: data.key });
		if (originalRes.error) return originalRes;

		return {
			error: undefined,
			data: {
				key: data.key,
				contentLength: originalRes.data.contentLength,
				contentType: originalRes.data.contentType,
				body: originalRes.data.body,
				etag: originalRes.data.etag,
			},
		};
	}

	data.publish(imageRes.data);
	(opened.reader ?? toWebReadable(processingBody)).cancel().catch(() => {});
	if (fallbackBody instanceof ReadableStream) {
		fallbackBody.cancel().catch(() => {});
	}

	let processedEtag =
		data.sourceBasedEtag ?? createBufferETag(imageRes.data.buffer);

	if (data.ifNoneMatch && matchesETag(data.ifNoneMatch, processedEtag)) {
		return {
			error: undefined,
			data: {
				key: data.processKey,
				contentLength: undefined,
				contentType: imageRes.data.mimeType,
				body: new Uint8Array(),
				etag: processedEtag,
				notModified: true,
			},
		};
	}

	const stream = new PassThrough();
	stream.end(imageRes.data.buffer);

	if (!imageRes.data.shouldStore) {
		return {
			error: undefined,
			data: {
				key: data.processKey,
				contentLength: imageRes.data.size,
				contentType: imageRes.data.mimeType,
				body: stream,
				etag: processedEtag,
			},
		};
	}

	const processedCountRes = await counting;
	if (
		processedCountRes.error ||
		processedCountRes.data >=
			context.config.media.images.cache.maxVariantsPerFile
	) {
		return {
			error: undefined,
			data: {
				key: data.processKey,
				contentLength: imageRes.data.size,
				contentType: imageRes.data.mimeType,
				body: stream,
				etag: processedEtag,
			},
		};
	}

	const canStoreRes = await checkCanStore(context, {
		size: imageRes.data.size,
	});
	if (canStoreRes.error) {
		return {
			error: undefined,
			data: {
				key: data.processKey,
				contentLength: imageRes.data.size,
				contentType: imageRes.data.mimeType,
				body: stream,
				etag: processedEtag,
			},
		};
	}

	if (
		context.config.media.images.cache.enabled &&
		!processedImageWrites.isPaused()
	) {
		const storageLimit = context.config.media.limits.storageBytes;
		const adjustStorageRes = await adjustStorageUsage(context, {
			delta: imageRes.data.size,
			max: storageLimit === false ? undefined : storageLimit,
			min: 0,
		});
		if (adjustStorageRes.error || !adjustStorageRes.data.applied) {
			if (adjustStorageRes.error) processedImageWrites.pause();
			return {
				error: undefined,
				data: {
					key: data.processKey,
					contentLength: imageRes.data.size,
					contentType: imageRes.data.mimeType,
					body: stream,
					etag: processedEtag,
				},
			};
		}

		const claimedAt = new Date().toISOString();
		const claimRes = await ProcessedImages.createIfMissing({
			key: data.processKey,
			mediaKey: data.key,
			adapterKey: data.storage.key,
			fileSize: imageRes.data.size,
			createdAt: claimedAt,
		});
		if (claimRes.error !== undefined || claimRes.data === undefined) {
			if (claimRes.error !== undefined) processedImageWrites.pause();
			await adjustStorageUsage(context, {
				delta: imageRes.data.size * -1,
				min: 0,
			});

			return {
				error: undefined,
				data: {
					key: data.processKey,
					contentLength: imageRes.data.size,
					contentType: imageRes.data.mimeType,
					body: stream,
					etag: processedEtag,
				},
			};
		}

		const uploadRes = await data.storage.upload(context, {
			key: data.processKey,
			body: imageRes.data.buffer,
			mimeType: imageRes.data.mimeType,
			extension: imageRes.data.extension,
			size: imageRes.data.size,
			type: "image",
		});
		const ownRecord: QueryBuilderWhere<"lucid_processed_images"> = [
			{ key: "key", operator: "=", value: data.processKey },
			{ key: "created_at", operator: "=", value: claimedAt },
		];
		if (uploadRes.error !== undefined) {
			processedImageWrites.pause();
			const releasedRes = await ProcessedImages.deleteSingle({
				returning: ["file_size"],
				where: ownRecord,
			});
			if (releasedRes.data) {
				await adjustStorageUsage(context, {
					delta: releasedRes.data.file_size * -1,
					min: 0,
				});
			}

			return {
				error: undefined,
				data: {
					key: data.processKey,
					contentLength: imageRes.data.size,
					contentType: imageRes.data.mimeType,
					body: stream,
					etag: processedEtag,
				},
			};
		}

		if (uploadRes.data?.etag) {
			processedEtag = uploadRes.data.etag;
		}

		const recordRes = await ProcessedImages.selectSingle({
			select: ["key"],
			where: ownRecord,
		});
		if (recordRes.error === undefined && recordRes.data === undefined) {
			await deleteFilesAfterCommit(context, [
				{ key: data.processKey, adapterKey: data.storage.key },
			]);
		}
	}

	return {
		error: undefined,
		data: {
			key: data.processKey,
			contentLength: imageRes.data.size,
			contentType: imageRes.data.mimeType,
			body: stream,
			etag: processedEtag,
		},
	};
};

export default processVariant;
