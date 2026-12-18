import crypto from "node:crypto";
import { copy } from "../../../libs/i18n/index.js";
import { OptionsRepository } from "../../../libs/repositories/index.js";
import hashUserToken from "../../../utils/helpers/hash-user-token.js";
import type { ServiceFn } from "../../../utils/services/types.js";

/**
 * Checks a setup token against the stored hash in constant time. Run it in the transaction that
 * creates the first account. A wrong token gets the same error whether or not one was ever created,
 * so the error never says whether a token exists.
 */
const validateToken: ServiceFn<
	[
		{
			token: string;
		},
	],
	undefined
> = async (context, data) => {
	const Options = new OptionsRepository(context.db);

	const optionRes = await Options.selectSingle({
		select: ["value_text", "value_int"],
		where: [
			{
				key: "name",
				operator: "=",
				value: "setup_token",
			},
		],
	});
	if (optionRes.error) return optionRes;

	const presented = Buffer.from(hashUserToken(data.token), "hex");
	const stored = Buffer.from(optionRes.data?.value_text ?? "", "hex");
	if (
		presented.length !== stored.length ||
		!crypto.timingSafeEqual(presented, stored)
	) {
		return {
			error: {
				type: "authorization",
				status: 401,
				message: copy("server:core.setup.token.invalid.message"),
			},
			data: undefined,
		};
	}

	if ((optionRes.data?.value_int ?? 0) <= Date.now()) {
		return {
			error: {
				type: "authorization",
				status: 401,
				message: copy("server:core.setup.token.expired.message"),
			},
			data: undefined,
		};
	}

	return {
		error: undefined,
		data: undefined,
	};
};

export default validateToken;
