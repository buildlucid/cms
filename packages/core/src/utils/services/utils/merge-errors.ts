import type { LucidErrorData } from "../../../types/errors.js";
import errorTypeDefaults from "../../errors/error-type-defaults.js";

const mergeServiceError = (
	error: LucidErrorData,
	defaultError?: Omit<Partial<LucidErrorData>, "issues" | "errors">,
): LucidErrorData => {
	const errorTypeRes = errorTypeDefaults({
		...error,
		name: error.name ?? defaultError?.name,
		message: error.message ?? defaultError?.message,
	});
	error.status = errorTypeRes.status;
	error.name = errorTypeRes.name;
	error.message = errorTypeRes.message;

	return {
		type: error.type ?? defaultError?.type ?? "basic",
		name: error.name,
		message: error.message,
		status: error.status ?? defaultError?.status ?? 500,
		code: error.code ?? defaultError?.code ?? undefined,
		key: error.key ?? defaultError?.key ?? undefined,
		issues: error.issues ?? undefined,
		errors: error.errors ?? undefined,
		cause: error.cause ?? defaultError?.cause ?? undefined,
	};
};

export default mergeServiceError;
