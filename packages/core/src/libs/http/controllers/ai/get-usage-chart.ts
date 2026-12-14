import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/ai.js";
import { aiServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import { Permissions } from "../../../permission/definitions.js";
import authenticate from "../../middleware/authenticate.js";
import permissions from "../../middleware/permissions.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const getUsageChartController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Returns aggregated AI usage chart data.",
		tags: ["ai"],
		summary: "Get AI Usage Chart",
		responses: openApi.responses({
			dataSchema: controllerSchemas.getUsageChart.response,
		}),
		parameters: openApi.parameters({
			query: controllerSchemas.getUsageChart.query.string,
		}),
	})),
	authenticate(),
	permissions([Permissions.SettingsRead]),
	validate("query", controllerSchemas.getUsageChart.query.string),
	async (c) => {
		const context = createServiceContext(c);
		const query = c.req.valid("query");

		const aiUsageChart = await handleServiceResult(
			aiServices.getUsageChart(context, {
				query,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.ai.usage.chart.fetch.error.name"),
					message: copy(
						"server:core.routes.ai.usage.chart.fetch.error.message",
					),
				},
			},
		);
		if (aiUsageChart.error) throw new LucidError(aiUsageChart.error);

		c.status(200);
		return c.json(
			formatApiResponse(c, {
				data: aiUsageChart.data,
			}),
		);
	},
);

export default getUsageChartController;
