import { copy } from "../../libs/i18n/index.js";
import type { LucidErrorData } from "../../types/errors.js";
import type {
	Media,
	MediaCropInput,
	MediaOwnedImageInput,
	MediaOrigin,
	MediaType,
} from "../../types/response.js";
import type { MediaActor } from "../../utils/media/index.js";
import { transactional } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import checkFolderAccess from "../media-folders/checks/check-folder-access.js";
import checkHasMediaStorage from "./checks/check-has-media-storage.js";
import claimAwaitingSync from "./helpers/claim-awaiting-sync.js";
import inspectAwaitingUpload from "./helpers/inspect-awaiting-upload.js";
import type { InspectedUpload } from "./helpers/inspect-upload.js";
import registerUploadedMedia from "./helpers/register-uploaded-media.js";
import syncMedia from "./strategies/sync-media.js";

type ImageUpload = Extract<MediaOwnedImageInput, { id?: never }>;

/** Keeps the attachment's validation errors separate from the main file's. */
export const ownedImageError = (error: LucidErrorData): LucidErrorData => ({
	...error,
	errors: error.errors ? { ownedImage: error.errors } : undefined,
});

/** Registers a pending image inside the parent's transaction, using the same upload checks. */
export const createOwnedImage: ServiceFn<
	[
		{
			image: ImageUpload;
			parentType: MediaType;
			ownerUserId?: number | null;
			isSystem?: boolean;
			actor: MediaActor;
			userId: number | null;
			agentRunId?: string;
		},
	],
	{ posterId: number } | { darkVariantId: number }
> = async (context, { image, parentType, ...owner }) => {
	if (parentType !== "image" && parentType !== "video") {
		return {
			error: {
				type: "basic",
				status: 400,
				message: copy("server:core.media.owned.parent.type"),
			},
			data: undefined,
		};
	}
	const result = await createSingle(context, {
		...image,
		...owner,
		allowedType: "image",
		origin: image.origin ?? "human",
		alt: parentType === "video" ? image.alt : undefined,
		focalPoint: image.focalPoint ?? undefined,
		crop: image.crop ?? undefined,
	});
	if (result.error) {
		return { error: ownedImageError(result.error), data: undefined };
	}
	return {
		error: undefined,
		data:
			parentType === "video"
				? { posterId: result.data.id }
				: { darkVariantId: result.data.id },
	};
};

const createSingle: ServiceFn<
	[
		{
			key: string;
			/** Portable identity, eg. from an import. Defaults to a new one. */
			uid?: string;
			fileName: string;
			folderId?: number | null;
			/** Makes the media personal to this user, such as an agent chat upload or a profile picture. */
			ownerUserId?: number | null;
			/** Marks media another record manages, such as an OAuth client logo. */
			isSystem?: boolean;
			origin: MediaOrigin;
			aiGenerationRequestId?: string;
			title?: { localeCode: string | null; value: string | null }[];
			alt?: { localeCode: string | null; value: string | null }[];
			description?: { localeCode: string | null; value: string | null }[];
			summary?: { localeCode: string | null; value: string | null }[];
			transcript?: { localeCode: string | null; value: string | null }[];
			width?: number;
			height?: number;
			duration?: number | null;
			focalPoint?: { x: number; y: number };
			blurHash?: string;
			averageColor?: string;
			base64?: string | null;
			isDark?: boolean;
			isLight?: boolean;
			ownedImage?: ImageUpload;
			posterId?: number | null;
			darkVariantId?: number | null;
			crop?: MediaCropInput;
			expectedSize?: number;
			validation?: { maxBytes?: number; mimeTypes?: readonly string[] };
			allowedType?: MediaType;
			actor: MediaActor;
			userId: number | null;
			agentRunId?: string;
		},
		InspectedUpload?,
	],
	Media
> = async (context, data, inspected) => {
	const folderAccessRes = await checkFolderAccess(context, {
		folderId: data.folderId,
	});
	if (folderAccessRes.error) return folderAccessRes;

	const claimRes = await claimAwaitingSync(context, {
		key: data.key,
	});
	if (claimRes.error) return claimRes;

	const syncMediaRes = await syncMedia(context, {
		key: data.key,
		adapterKey: claimRes.data.adapterKey,
		fileName: data.fileName,
		allowedType: data.allowedType,
		expectedSize: data.expectedSize,
		validation: data.validation,
		inspected,
	});
	if (syncMediaRes.error) return syncMediaRes;

	// oxlint-disable-next-line lucid/comments -- rollback does not remove the stored file
	// The transaction rolls back database writes but not the stored file, so delete it on failure.
	let registered = false;
	try {
		const owned =
			data.ownedImage &&
			(await createOwnedImage(context, {
				image: data.ownedImage,
				parentType: syncMediaRes.data.type,
				ownerUserId: data.ownerUserId,
				isSystem: data.isSystem,
				actor: data.actor,
				userId: data.userId,
				agentRunId: data.agentRunId,
			}));
		if (owned?.error) return owned;
		const result = await registerUploadedMedia(
			context,
			{ ...data, ...owned?.data, public: claimRes.data.public },
			syncMediaRes.data,
		);
		registered = !result.error;
		return result;
	} finally {
		if (!registered) {
			const storage = await checkHasMediaStorage(context, {
				adapterKey: syncMediaRes.data.storageAdapterKey,
			});
			if (storage.data) {
				await storage.data.delete(context, { key: syncMediaRes.data.key });
			}
		}
	}
};

const register = transactional(createSingle, { isolate: true });

const createMedia: ServiceFn<
	[Parameters<typeof createSingle>[1]],
	Media
> = async (context, data) =>
	register(context, data, await inspectAwaitingUpload(context, data.key));

export default createMedia;
