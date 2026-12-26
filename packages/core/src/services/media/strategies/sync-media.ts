import constants from "../../../constants/constants.js";
import { copy } from "../../../libs/i18n/index.js";
import type {
	MediaAdapterData,
	MediaHdr,
	MediaStatus,
	MediaType,
} from "../../../types/response.js";
import { formatBytes } from "../../../utils/helpers/index.js";
import mediaAdapterDataSchema from "../../../utils/media/adapter-data.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import adjustStorageUsage from "../adjust-storage-usage.js";
import checkCanStoreMedia from "../checks/check-can-store-media.js";
import checkHasMediaStorage from "../checks/check-has-media-storage.js";
import inspectUpload, {
	type InspectedUpload,
} from "../helpers/inspect-upload.js";
import validateUploadedMedia from "../helpers/validate-uploaded-media.js";

/** A checked upload, ready to be saved as media. */
export type SyncedMedia = {
	mimeType: string;
	name: string;
	type: MediaType;
	extension: string;
	size: number;
	key: string;
	etag: string | null;
	status: MediaStatus;
	width: number | null;
	height: number | null;
	duration: number | null;
	/** HDR encoding detected from the file. */
	hdr: MediaHdr | null;
	storageAdapterKey: string;
	storageAdapterData: MediaAdapterData | null;
};

/**
 * Checks an upload's size, type and the storage it needs, and counts it as stored. A refused
 * upload is deleted.
 */
const syncMedia: ServiceFn<
	[
		{
			key: string;
			/** The storage adapter the upload went to. */
			adapterKey: string;
			fileName: string;
			expectedSize?: number;
			validation?: { maxBytes?: number; mimeTypes?: readonly string[] };
			allowedType?: MediaType;
			/** The file this one replaces, whose type it must keep and whose size it takes over. */
			replaces?: { size: number; type: MediaType };
			/** What storage said about the file, when it was read before the transaction. */
			inspected?: InspectedUpload;
		},
	],
	SyncedMedia
> = async (context, data) => {
	if (data.key.startsWith(`${constants.media.processedKey}/`)) {
		return {
			error: {
				type: "basic",
				status: 400,
				message: copy("server:core.media.errors.not.awaiting.sync"),
			},
			data: undefined,
		};
	}

	const mediaStorageRes = await checkHasMediaStorage(context, {
		adapterKey: data.adapterKey,
	});
	if (mediaStorageRes.error) return mediaStorageRes;

	const inspectedRes = data.inspected
		? { error: undefined, data: data.inspected }
		: await inspectUpload(context, {
				key: data.key,
				storage: mediaStorageRes.data,
			});
	if (inspectedRes.error) return inspectedRes;
	const { meta, detectedMimeType, hdr } = inspectedRes.data;

	if (data.expectedSize !== undefined && data.expectedSize !== meta.size) {
		return {
			error: {
				status: 400,
				message: copy("server:core.media.upload.size.mismatch"),
			},
			data: undefined,
		};
	}

	const storageAdapterData = mediaAdapterDataSchema
		.nullable()
		.parse(meta.adapterData ?? null);

	const fileMetaData = await validateUploadedMedia({
		detectedMimeType,
		mimeType: meta.mimeType,
		fileName: data.fileName,
		allowedType: data.allowedType,
		mimeTypes: data.validation?.mimeTypes,
		expectedType: data.replaces?.type,
	});
	if (fileMetaData.error) {
		await mediaStorageRes.data.delete(context, {
			key: data.key,
		});
		return fileMetaData;
	}

	const storedTypes = mediaStorageRes.data.types;
	if (storedTypes && !storedTypes.includes(fileMetaData.data.type)) {
		await mediaStorageRes.data.delete(context, {
			key: data.key,
		});
		return {
			error: {
				type: "basic",
				status: 400,
				errors: {
					file: {
						code: "media_error",
						message: copy("server:core.media.errors.detected.type.mismatch"),
					},
				},
			},
			data: undefined,
		};
	}

	const proposedSizeRes = await checkCanStoreMedia(context, {
		size: meta.size,
		type: fileMetaData.data.type,
		maxBytes: data.validation?.maxBytes,
	});
	if (proposedSizeRes.error) {
		await mediaStorageRes.data.delete(context, {
			key: data.key,
		});
		return proposedSizeRes;
	}

	const storageLimit = context.config.media.limits.storageBytes;
	const adjustStorageRes = await adjustStorageUsage(context, {
		delta: meta.size - (data.replaces?.size ?? 0),
		max: storageLimit === false ? undefined : storageLimit,
		min: 0,
	});
	if (adjustStorageRes.error) return adjustStorageRes;

	if (!adjustStorageRes.data.applied) {
		if (storageLimit === false) {
			return {
				error: {
					type: "basic",
					status: 500,
				},
				data: undefined,
			};
		}

		await mediaStorageRes.data.delete(context, {
			key: data.key,
		});

		return {
			error: {
				type: "basic",
				message: copy("server:core.files.validation.storage.limit.exceeded", {
					data: {
						size: formatBytes(storageLimit),
					},
				}),
				status: 413,
				errors: {
					file: {
						code: "storage",
						message: copy(
							"server:core.files.validation.storage.limit.exceeded",
							{
								data: {
									size: formatBytes(storageLimit),
								},
							},
						),
					},
				},
			},
			data: undefined,
		};
	}

	return {
		error: undefined,
		data: {
			mimeType: fileMetaData.data.mimeType,
			type: fileMetaData.data.type,
			extension: fileMetaData.data.extension,
			size: meta.size,
			name: data.fileName,
			key: data.key,
			etag: meta.etag,
			status: meta.status,
			width: meta.width ?? null,
			height: meta.height ?? null,
			duration: meta.duration ?? null,
			hdr: fileMetaData.data.type === "image" ? hdr : null,
			storageAdapterKey: mediaStorageRes.data.key,
			storageAdapterData,
		},
	};
};

export default syncMedia;
