import { copy } from "../../../libs/i18n/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";

/** Refuses changes from the admin while a key in the config makes the connection. */
const checkNotManaged = (context: ServiceContext) =>
	context.config.connection?.key
		? {
				error: {
					type: "basic" as const,
					status: 409,
					key: "connection_managed",
					name: copy("server:core.connection.error.name"),
					message: copy("server:core.connection.managed"),
				},
				data: undefined,
			}
		: { error: undefined, data: undefined };

export default checkNotManaged;
