import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/i18n.js";
import { i18nServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const getAdminTranslationsController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Returns merged admin interface translations for a locale.",
		tags: ["i18n"],
		summary: "Get Admin Translations",
		responses: openApi.responses({
			dataSchema: controllerSchemas.getAdminTranslations.response,
		}),
		parameters: openApi.parameters({
			params: controllerSchemas.getAdminTranslations.params,
		}),
	})),
	authenticate(),
	validate("param", controllerSchemas.getAdminTranslations.params),
	async (c) => {
		const { locale } = c.req.valid("param");
		const context = createServiceContext(c);

		const translations = await handleServiceResult(
			i18nServices.getAdminTranslations(context, { locale }),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.errors.default.name"),
					message: copy("server:core.errors.default.message"),
				},
			},
		);
		if (translations.error) throw new LucidError(translations.error);

		c.status(200);
		return c.json(
			formatApiResponse(c, {
				data: translations.data,
			}),
		);
	},
);

export default getAdminTranslationsController;
