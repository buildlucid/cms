import type z from "zod";
import generateMediaAlt from "../../../../services/ai/features/generate-media-alt.js";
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

export type ToolkitMediaGenerateAltTextInput = z.input<typeof inputSchema>;
/** Localized alt text and generation usage. */
export type ToolkitMediaGenerateAltTextResult = NonNullable<
	Awaited<ReturnType<typeof generateMediaAlt>>["data"]
>;

/** Generates alt text for a stored image. Pass `alt` to `updateSingle` to save it. */
const generateAltText = (
	context: ServiceContext,
	input: ToolkitMediaGenerateAltTextInput,
): ServiceResponse<ToolkitMediaGenerateAltTextResult> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			const userRes = await resolveActorUser(context, { actor });
			if (userRes.error) return userRes;
			if (
				!hasAccess({
					user: userRes.data,
					requiredPermissions: [
						Permissions.AiGenerateAltText,
						Permissions.MediaRead,
					],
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

			return generateMediaAlt(context, { ...data, actor: userRes.data });
		},
		name: {
			key: "core.toolkit.media.generate-alt-text.error.name",
			defaultMessage: "Media Toolkit Error",
		},
		message: {
			key: "core.toolkit.media.generate-alt-text.error.message",
			defaultMessage: "Lucid toolkit could not generate the alt text.",
		},
	});

export default generateAltText;
