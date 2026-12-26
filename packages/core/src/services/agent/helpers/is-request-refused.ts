import type { LucidErrorData } from "../../../types/errors.js";

const refusals = new Set([
	"billing_ai_required",
	"ai_feature_disabled",
	"insufficient_api_credit",
	"api_credit_debt_outstanding",
	"connection_monthly_cap_reached",
]);

/** Whether Lucid refused the request before it could incur a charge. */
const isRequestRefused = (error: LucidErrorData) =>
	error.status === 403 && error.key !== undefined && refusals.has(error.key);

export default isRequestRefused;
