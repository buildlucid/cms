import type {
	MediaStorageAdapterGetMetaResponse,
	ResolvedMediaStorageAdapter,
} from "../../../libs/media-storage/types.js";
import type { MediaHdr } from "../../../types/response.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import detectStreamHdr from "./detect-stream-hdr.js";
import detectStreamMimeType from "./detect-stream-mime-type.js";

/** What an uploaded file turned out to be when it was read back from storage. */
export type InspectedUpload = {
	meta: MediaStorageAdapterGetMetaResponse;
	/** The type its bytes show, or null when they don't say or can't be read yet. */
	detectedMimeType: string | null;
	hdr: MediaHdr | null;
};

/** Reads what the checks on an upload need from storage. */
const inspectUpload: ServiceFn<
	[{ key: string; storage: ResolvedMediaStorageAdapter }],
	InspectedUpload
> = async (context, { key, storage }) => {
	const metaRes = await storage.getMeta(context, { key });
	if (metaRes.error) return metaRes;

	const meta = metaRes.data;
	if (meta.status === "processing") {
		return {
			error: undefined,
			data: { meta, detectedMimeType: null, hdr: null },
		};
	}

	const { stream } = storage;
	const detectHdr = (mimeType: string | null) =>
		mimeType?.startsWith("image/")
			? detectStreamHdr(context, stream, { key, mimeType })
			: null;
	const [detectedMimeType, declaredHdr] = await Promise.all([
		detectStreamMimeType(context, stream, key),
		detectHdr(meta.mimeType),
	]);

	return {
		error: undefined,
		data: {
			meta,
			detectedMimeType,
			hdr:
				detectedMimeType === null || detectedMimeType === meta.mimeType
					? declaredHdr
					: await detectHdr(detectedMimeType),
		},
	};
};

export default inspectUpload;
