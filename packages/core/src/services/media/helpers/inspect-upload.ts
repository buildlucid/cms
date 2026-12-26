import type { ResolvedMediaStorageAdapter } from "../../../libs/media-storage/types.js";
import { MediaAwaitingSyncRepository } from "../../../libs/repositories/index.js";
import type { MediaHdr } from "../../../types/response.js";
import type {
	ServiceContext,
	ServiceFn,
} from "../../../utils/services/types.js";
import checkHasMediaStorage from "../checks/check-has-media-storage.js";
import detectStreamHdr from "./detect-stream-hdr.js";
import detectStreamMimeType from "./detect-stream-mime-type.js";

type UploadMeta = Extract<
	Awaited<ReturnType<ResolvedMediaStorageAdapter["getMeta"]>>,
	{ error: undefined }
>["data"];

/** What an uploaded file turned out to be when it was read back from storage. */
export type InspectedUpload = {
	meta: UploadMeta;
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

/**
 * Inspects an upload before the transaction that registers it, because some databases answer
 * nothing else while one is open. Returns nothing for a key that isn't waiting to be registered.
 */
export const inspectAwaitingUpload = async (
	context: ServiceContext,
	key: string,
): Promise<InspectedUpload | undefined> => {
	if (context.db.isTransaction) return;

	const MediaAwaitingSync = new MediaAwaitingSyncRepository(context.db);
	const awaitingRes = await MediaAwaitingSync.selectSingle({
		select: ["adapter_key"],
		where: [{ key: "key", operator: "=", value: key }],
	});
	if (!awaitingRes.data) return;

	const storageRes = await checkHasMediaStorage(context, {
		adapterKey: awaitingRes.data.adapter_key,
	});
	if (storageRes.error) return;

	const inspectedRes = await inspectUpload(context, {
		key,
		storage: storageRes.data,
	});
	return inspectedRes.data;
};

export default inspectUpload;
