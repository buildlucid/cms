import { copy } from "../../../libs/i18n/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../utils/services/types.js";

/** Refuses changes from the admin while a key in the config makes the connection. */
const checkNotManaged = (
	context: ServiceContext,
): Awaited<ServiceResponse<undefined>> => {
	if (context.config.connection?.key) {
		return {
			error: {
				type: "basic",
				status: 409,
				key: "connection_managed",
				name: copy("server:core.connection.error.name"),
				message: copy("server:core.connection.managed"),
			},
			data: undefined,
		};
	}

	return { error: undefined, data: undefined };
};

export default checkNotManaged;
