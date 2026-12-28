import { MediaAwaitingSyncRepository } from "../../../libs/repositories/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import checkHasMediaStorage from "../checks/check-has-media-storage.js";
import inspectUpload, { type InspectedUpload } from "./inspect-upload.js";

/**
 * Inspects an upload before the transaction that registers it, because some databases answer
 * nothing else while one is open. Returns nothing for a key that isn't waiting to be registered.
 */
const inspectAwaitingUpload = async (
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

export default inspectAwaitingUpload;
