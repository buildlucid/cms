import formatter from "../../../libs/formatters/index.js";
import { copy } from "../../../libs/i18n/index.js";
import { Permissions } from "../../../libs/permission/definitions.js";
import getActor from "../../../libs/permission/get-actor.js";
import hasAccess from "../../../libs/permission/has-access.js";
import {
	DocumentReferencesRepository,
	MediaRepository,
	MediaShareLinksRepository,
	UsersRepository,
} from "../../../libs/repositories/index.js";
import type { MediaOwnership, MediaType } from "../../../types/response.js";
import {
	getMediaOwnership,
	type MediaActor,
} from "../../../utils/media/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import permanentlyDeleteMedia from "./permanently-delete-media.js";

const isSameOwnership = (a: MediaOwnership, b: MediaOwnership) =>
	a.type === "user"
		? b.type === "user" && a.userId === b.userId
		: a.type === b.type;

/** Attaches a poster or dark variant and deletes the previous image and its crops. */
const setOwnedImage: ServiceFn<
	[
		{
			parentId: number;
			type: MediaType;
			ownership: MediaOwnership;
			actor: MediaActor;
			currentId?: number;
			posterId?: number | null;
			darkVariantId?: number | null;
			userId: number | null;
			agentRunId?: string;
		},
	],
	undefined
> = async (context, data) => {
	if (data.posterId != null && data.type !== "video") {
		return {
			error: {
				type: "basic",
				status: 400,
				message: copy("server:core.media.poster.video.only"),
			},
			data: undefined,
		};
	}
	if (data.darkVariantId != null && data.type !== "image") {
		return {
			error: {
				type: "basic",
				status: 400,
				message: copy("server:core.media.dark.image.only"),
			},
			data: undefined,
		};
	}
	const dark = data.type === "image";
	const field = dark ? "darkVariantId" : "posterId";
	const id = data[field];
	if (id === undefined || id === data.currentId) {
		return { error: undefined, data: undefined };
	}

	const Media = new MediaRepository(context.db);
	if (id !== null) {
		if (id === data.parentId) {
			return {
				error: {
					type: "basic",
					status: 400,
					errors: {
						[field]: {
							code: "media_error",
							message: copy("server:core.media.owned.self"),
						},
					},
				},
				data: undefined,
			};
		}
		// Claim once, even when two parents try to attach the same upload.
		const lock = await Media.lockForUpdate({ id });
		if (lock.error) return lock;
		const missing = {
			status: 404,
			message: copy("server:core.media.owned.not.found"),
		};
		const image = await Media.selectSingleById({
			id,
			validation: { enabled: true, defaultError: missing },
		});
		if (image.error) return image;
		const ownership = getMediaOwnership(image.data);
		if (
			formatter.formatBoolean(image.data.is_deleted) ||
			!isSameOwnership(ownership, data.ownership)
		) {
			return { error: { type: "basic", ...missing }, data: undefined };
		}
		// Editors can attach their own uploads. Taking someone else's file out of
		// the library also requires permission to delete it.
		if (
			ownership.type === "library" &&
			data.actor.type === "user" &&
			!hasAccess({
				user: data.actor.user,
				resourceOwnerId: image.data.created_by ?? undefined,
				requiredPermissions: [Permissions.MediaDelete],
			})
		) {
			return {
				error: {
					type: "basic",
					status: 403,
					message: copy("server:core.permissions.denied"),
				},
				data: undefined,
			};
		}
		if (image.data.type !== "image" || image.data.owned_image.length > 0) {
			return {
				error: {
					type: "basic",
					status: 400,
					errors: {
						[field]: {
							code: "media_error",
							message: copy("server:core.media.owned.image.only"),
						},
					},
				},
				data: undefined,
			};
		}
		// Attached images leave the library and are deleted with their parent.
		const DocumentReferences = new DocumentReferencesRepository(context.db);
		const Users = new UsersRepository(context.db);
		const Shares = new MediaShareLinksRepository(context.db);
		const [dependants, users, share] = await Promise.all([
			DocumentReferences.selectDependants({
				resource: "media",
				table: "lucid_media",
				ids: [id],
			}),
			Users.selectProfilePictureUserIds({ mediaIds: [id] }),
			Shares.selectSingle({
				select: ["id"],
				where: [{ key: "media_id", operator: "=", value: id }],
			}),
		]);
		if (dependants.error) return dependants;
		if (users.error) return users;
		if (share.error) return share;
		if (dependants.data.length || users.data.length || share.data) {
			return {
				error: {
					type: "basic",
					status: 400,
					errors: {
						[field]: {
							code: "media_error",
							message: copy("server:core.media.owned.in.use"),
						},
					},
				},
				data: undefined,
			};
		}
	}

	if (data.currentId !== undefined) {
		const removed = await permanentlyDeleteMedia(context, {
			id: data.currentId,
			invalidateCache: false,
			actor: getActor(data),
		});
		if (removed.error) return removed;
	}

	if (id !== null) {
		const attached = await Media.updateSingle({
			where: [{ key: "id", operator: "=", value: id }],
			data: {
				folder_id: null,
				parent_media_id: data.parentId,
				relation_type: dark ? "dark" : "poster",
				updated_at: new Date().toISOString(),
				updated_by: data.userId,
			},
			validation: { enabled: true },
		});
		if (attached.error) return attached;
	}

	return { error: undefined, data: undefined };
};

export default setOwnedImage;
