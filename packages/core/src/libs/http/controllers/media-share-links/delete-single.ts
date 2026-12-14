import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/media-share-links.js";
import { mediaShareLinkServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import { Permissions } from "../../../permission/definitions.js";
import authenticate from "../../middleware/authenticate.js";
import permissions from "../../middleware/permissions.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const deleteSingleController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Delete a media share link.",
		tags: ["media-share-links"],
		summary: "Delete Media Share Link",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			params: controllerSchemas.deleteSingle.params,
			headers: { csrf: true },
		}),
	})),
	validateCsrf(),
	authenticate(),
	permissions([Permissions.MediaDelete]),
	validate("param", controllerSchemas.deleteSingle.params),
	async (c) => {
		const { id, linkId } = c.req.valid("param");
		const context = createServiceContext(c);

		const deleteRes = await handleServiceResult(
			mediaShareLinkServices.deleteSingle(context, {
				mediaId: Number.parseInt(id, 10),
				linkId: Number.parseInt(linkId, 10),
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.media.share.links.delete.error.name"),
					message: copy(
						"server:core.routes.media.share.links.delete.error.message",
					),
				},
			},
		);
		if (deleteRes.error) throw new LucidError(deleteRes.error);

		c.status(204);
		return c.body(null);
	},
);

export default deleteSingleController;
