import { transactional } from "./transactions/index.js";
import type { ServiceContext, ServiceFn, ServiceResponse } from "./types.js";

const withTransaction = <T>(
	context: ServiceContext,
	operation: ServiceFn<[], T>,
	options?: { isolate?: boolean },
): ServiceResponse<T> => transactional(operation, options)(context);

export default withTransaction;
