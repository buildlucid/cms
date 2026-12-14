import { copy } from "../../libs/i18n/index.js";
import logger from "../../libs/logger/index.js";
import LucidError from "../errors/lucid-error.js";
import type { ServiceResponse } from "./types.js";
import mergeServiceError from "./utils/merge-errors.js";

/** Applies fallback error details to a service result and catches rejected calls. */
const handleServiceResult = async <T>(
	operation: ServiceResponse<T>,
	options?: {
		defaultError?: Parameters<typeof mergeServiceError>[1];
		logError?: boolean;
	},
): ServiceResponse<T> => {
	try {
		const result = await operation;
		if (!result.error) return result;
		return {
			error: mergeServiceError(result.error, options?.defaultError),
			data: undefined,
		};
	} catch (error) {
		if (error instanceof LucidError) {
			return {
				error: mergeServiceError({ ...error.error }, options?.defaultError),
				data: undefined,
			};
		}
		if (options?.logError) {
			logger.error({
				error,
				event: "service.execution.failed",
				message: "Service execution failed",
			});
		}
		return {
			error: mergeServiceError(
				{
					message: copy("server:core.errors.default.message"),
					cause: error,
				},
				options?.defaultError,
			),
			data: undefined,
		};
	}
};

export default handleServiceResult;
