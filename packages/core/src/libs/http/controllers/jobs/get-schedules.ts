import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/jobs.js";
import { jobServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import { Permissions } from "../../../permission/definitions.js";
import authenticate from "../../middleware/authenticate.js";
import permissions from "../../middleware/permissions.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import buildFormattedQuery from "../../utils/build-formatted-query.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const getSchedulesController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Returns the schedules registered on active job definitions.",
		tags: ["jobs"],
		summary: "Get Job Schedules",
		responses: openApi.responses({
			dataSchema: controllerSchemas.getSchedules.response,
			paginated: true,
		}),
		parameters: openApi.parameters({
			query: controllerSchemas.getSchedules.query.string,
		}),
	})),
	authenticate(),
	permissions([Permissions.JobsRead]),
	validate("query", controllerSchemas.getSchedules.query.string),
	async (c) => {
		const formattedQuery = await buildFormattedQuery(
			c,
			controllerSchemas.getSchedules.query.formatted,
			{ nullableFields: ["pausedAt"] },
		);
		const context = createServiceContext(c);

		const schedules = await handleServiceResult(
			jobServices.getSchedules(context, { query: formattedQuery }),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.job.fetch.error.name"),
					message: copy("server:core.routes.job.fetch.error.message"),
				},
			},
		);
		if (schedules.error) throw new LucidError(schedules.error);

		c.status(200);
		return c.json(
			formatApiResponse(c, {
				data: schedules.data.data,
				pagination: {
					count: schedules.data.count,
					page: formattedQuery.page,
					perPage: formattedQuery.perPage,
				},
			}),
		);
	},
);

export default getSchedulesController;
