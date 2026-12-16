import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/notifications.js";
import { notificationServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const getSummaryController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Unread notifications, inbox to-dos and pending request reviews. Poll this instead of the lists.",
		tags: ["notifications"],
		summary: "Get Notification Summary",
		responses: openApi.responses({
			dataSchema: controllerSchemas.getSummary.response,
		}),
	})),
	authenticate(),
	async (c) => {
		const context = createServiceContext(c);

		const result = await handleServiceResult(
			notificationServices.getSummary(context, {
				user: c.get("auth"),
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.notifications.error.name"),
					message: copy("server:core.routes.notifications.error.message"),
				},
			},
		);
		if (result.error) throw new LucidError(result.error);

		c.status(200);
		return c.json(formatApiResponse(c, { data: result.data }));
	},
);

export default getSummaryController;
