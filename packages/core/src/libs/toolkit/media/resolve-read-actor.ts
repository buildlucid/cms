import resolveActorUser from "../../../services/users/helpers/resolve-actor-user.js";
import type { MediaActor } from "../../../utils/media/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../utils/services/types.js";
import { copy } from "../../i18n/index.js";
import type { Actor } from "../../permission/actor.js";
import { Permissions } from "../../permission/definitions.js";
import hasAccess from "../../permission/has-access.js";

/** The media a toolkit read reaches: library media with `libraryOnly`, what a user actor with `media:read` sees in the admin, or all media for the system. */
const resolveReadActor = async (
	context: ServiceContext,
	data: { actor: Actor; libraryOnly: boolean },
): ServiceResponse<MediaActor> => {
	if (data.libraryOnly) return { error: undefined, data: { type: "content" } };

	if (data.actor.type === "user") context.cache?.noStore();
	const userRes = await resolveActorUser(context, { actor: data.actor });
	if (userRes.error) return userRes;

	const user = userRes.data;
	if (user.id === null) return { error: undefined, data: { type: "internal" } };
	if (!hasAccess({ user, requiredPermissions: [Permissions.MediaRead] })) {
		return {
			error: {
				status: 403,
				message: copy("server:core.toolkit.actor.permission.denied"),
			},
			data: undefined,
		};
	}
	return { error: undefined, data: { type: "user", user } };
};

export default resolveReadActor;
