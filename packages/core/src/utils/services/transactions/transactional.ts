import type { ServiceFn } from "../types.js";
import { startTransaction } from "./start-transaction.js";

/** Commits a successful service. Joins an existing transaction unless the service needs a savepoint. */
export const transactional =
	<Args extends unknown[], Data>(
		service: ServiceFn<Args, Data>,
		options?: { isolate?: boolean },
	): ServiceFn<Args, Data> =>
	async (context, ...args) => {
		if (context.db.isTransaction && !options?.isolate) {
			return service(context, ...args);
		}

		await using transaction = await startTransaction(context);
		const result = await service(transaction.context, ...args);
		if (!result.error) await transaction.commit();
		return result;
	};
