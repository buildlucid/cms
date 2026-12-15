import type {
	KyselyPlugin,
	PluginTransformQueryArgs,
	PluginTransformResultArgs,
} from "kysely";
import type { KyselyDb } from "../../types.js";

/** Checks that this client can still issue queries on its connection. */
export default class QueryGuardPlugin implements KyselyPlugin {
	constructor(private readonly check: () => void) {}

	transformQuery({ node }: PluginTransformQueryArgs) {
		this.check();
		return node;
	}

	async transformResult({ result }: PluginTransformResultArgs) {
		return result;
	}

	/** Kysely skips transformQuery for compiled SQL. Apply the same check to each new copy. */
	guardCompiledQueries(client: KyselyDb) {
		const execute = client.executeQuery.bind(client);
		client.executeQuery = async (query, options) => {
			this.check();
			return execute(query, options);
		};
	}
}
