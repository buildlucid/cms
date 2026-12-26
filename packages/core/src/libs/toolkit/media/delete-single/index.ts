import type z from "zod";
import deleteMediaPermanently from "../../../../services/media/delete-single-permanently.js";
import deleteMedia from "../../../../services/media/delete-single.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { copy } from "../../../i18n/index.js";
import { Permissions } from "../../../permission/definitions.js";
import hasAccess from "../../../permission/has-access.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitMediaDeleteSingleInput = z.input<typeof inputSchema>;

/**
 * Soft-deletes media by default. Set hard to permanently remove it and its owned files,
 * which stay in storage until `retention.removedFiles` runs out.
 */
const deleteSingle = (
	context: ServiceContext,
	input: ToolkitMediaDeleteSingleInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, hard, id }) => {
			const userRes = await resolveActorUser(context, { actor });
			if (userRes.error) return userRes;
			if (
				!hasAccess({
					user: userRes.data,
					requiredPermissions: [Permissions.MediaDelete],
				})
			) {
				return {
					error: {
						status: 403,
						message: copy("server:core.toolkit.actor.permission.denied"),
					},
					data: undefined,
				};
			}

			const user = userRes.data;

			return (hard ? deleteMediaPermanently : deleteMedia)(context, {
				id,
				actor: user.id === null ? { type: "internal" } : { type: "user", user },
				userId: user.id,
				agentRunId: actor.agentRunId,
			});
		},
		name: {
			key: "core.toolkit.media.delete-single.error.name",
			defaultMessage: "Media Toolkit Error",
		},
		message: {
			key: "core.toolkit.media.delete-single.error.message",
			defaultMessage: "Lucid toolkit could not delete single media.",
		},
	});

export default deleteSingle;
