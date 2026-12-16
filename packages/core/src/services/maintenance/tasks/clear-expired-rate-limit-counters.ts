import { RateLimitCountersRepository } from "../../../libs/repositories/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";

const clearExpiredRateLimitCounters: ServiceFn<[], undefined> = async (
	context,
) => {
	const RateLimitCounters = new RateLimitCountersRepository(context.db);

	const clearRes = await RateLimitCounters.deleteMultiple({
		where: [
			{
				key: "reset_at",
				operator: "<",
				value: new Date().toISOString(),
			},
		],
	});
	if (clearRes.error) return clearRes;

	return {
		error: undefined,
		data: undefined,
	};
};

export default clearExpiredRateLimitCounters;
