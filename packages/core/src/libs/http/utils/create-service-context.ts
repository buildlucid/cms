import constants from "../../../constants/constants.js";
import type { LucidHonoContext } from "../../../types/hono.js";
import { transactionOwner } from "../../../utils/services/transactions/owner.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import { createTranslator, resolveInterfaceLocale } from "../../i18n/index.js";
import createToolkit from "../../toolkit/create-toolkit.js";
import getClientAddress from "./get-client-address.js";

/** Builds a service context from the Hono context. */
const createServiceContext = (c: LucidHonoContext): ServiceContext => {
	const config = c.get("config");
	const env = c.get("env");
	const runtimeContext = c.get("runtimeContext");
	const db = c.get("db");

	const locale = resolveInterfaceLocale({
		config,
		locale: c.req.header(constants.headers.interfaceLocale),
		acceptLanguage: c.req.header("Accept-Language"),
	});
	const request = {
		url: c.req.url,
		ipAddress: getClientAddress(c),
		locale,
	};

	return {
		[transactionOwner]: c.get("ctx")?.[transactionOwner],
		waitUntil: c.get("ctx")?.waitUntil,
		db,
		config,
		queue: c.get("queue"),
		env,
		runtimeContext,
		kv: c.get("kv"),
		contentGeneration: c.get("contentGeneration"),
		contentChange: c.get("contentChange"),
		mediaStorage: c.get("mediaStorage"),
		mediaDelivery: c.get("mediaDelivery"),
		email: c.get("email"),
		captcha: c.get("captcha"),
		cdn: c.get("cdn"),
		agentRunner: c.get("agentRunner"),
		createToolkit,
		translate: createTranslator({ store: c.get("translationStore"), locale }),
		request,
	};
};

export default createServiceContext;
