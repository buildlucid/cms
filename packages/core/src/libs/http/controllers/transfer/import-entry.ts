import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/transfer.js";
import { transferServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const importEntryController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Imports one entry from an export file. A failed entry is returned as its result, so imports can carry on with the rest.",
		tags: ["transfer"],
		summary: "Import Entry",
		responses: openApi.responses({
			dataSchema: controllerSchemas.importEntry.response,
		}),
		parameters: openApi.parameters({
			headers: {
				csrf: true,
			},
		}),
		requestBody: openApi.requestBody(controllerSchemas.importEntry.body),
	})),
	validateCsrf(),
	authenticate(),
	validate("json", controllerSchemas.importEntry.body),
	async (c) => {
		const body = c.req.valid("json");
		const context = createServiceContext(c);
		const attachments = new Map(Object.entries(body.attachments ?? {}));

		//* entries save in their own transactions, so a file downloaded from the source site holds none open
		const resultRes = await handleServiceResult(
			transferServices.importEntry(context, {
				actor: { type: "user", userId: c.get("auth").id },
				source: body.source,
				resource: body.resource,
				entry: body.entry,
				mode: body.mode,
				pending: body.pending,
				final: body.final,
				file: async (path) => {
					const key = path ? attachments.get(path) : body.upload?.key;
					return key ? { type: "upload", key } : undefined;
				},
				dryRun: false,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.transfer.import.error.name"),
					message: copy("server:core.routes.transfer.import.error.message"),
				},
			},
		);
		if (resultRes.error) throw new LucidError(resultRes.error);

		c.status(200);
		return c.json(formatApiResponse(c, { data: resultRes.data }));
	},
);

export default importEntryController;
