import crypto from "node:crypto";
import constants from "../../../constants/constants.js";
import formatter from "../../../libs/formatters/index.js";
import {
	OptionsRepository,
	UsersRepository,
} from "../../../libs/repositories/index.js";
import getBaseUrl from "../../../utils/helpers/get-base-url.js";
import hashUserToken from "../../../utils/helpers/hash-user-token.js";
import urlAddPath from "../../../utils/helpers/url-add-path.js";
import { transactional } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";

/**
 * Creates a setup token while no account exists and returns the admin link that creates the first
 * one. Each token replaces the last, so only the newest link works. Commands create one on request.
 * Runtimes pass `keepUnexpired` when they start, so a restart, or another instance, doesn't break a
 * link someone may be using: the token is then stored only where none is or the stored one has
 * expired, in one statement, so instances that start together don't replace each other's link.
 */
const createLink: ServiceFn<
	[options?: { keepUnexpired?: boolean }],
	| { status: "created"; link: string }
	| { status: "kept" }
	| { status: "account-exists" }
> = async (context, options) => {
	const Users = new UsersRepository(context.db);
	const Options = new OptionsRepository(context.db);

	const userCountRes = await Users.count({ where: [] });
	if (userCountRes.error) return userCountRes;

	if (formatter.parseCount(userCountRes.data?.count) > 0) {
		return {
			error: undefined,
			data: { status: "account-exists" },
		};
	}

	const token = crypto.randomBytes(32).toString("hex");
	const data = {
		name: "setup_token",
		value_text: hashUserToken(token),
		value_int: Date.now() + constants.setupToken.expirationMinutes * 60 * 1000,
		value_bool: null,
	} as const;

	if (options?.keepUnexpired) {
		const writeRes = await Options.upsertIfExpired({ data });
		if (writeRes.error) return writeRes;

		if (!writeRes.data) {
			return {
				error: undefined,
				data: { status: "kept" },
			};
		}
	} else {
		const upsertRes = await Options.upsertSingle({ data });
		if (upsertRes.error) return upsertRes;
	}

	const link = new URL(
		urlAddPath(getBaseUrl(context), constants.setupToken.path),
	);
	link.searchParams.set("token", token);

	return {
		error: undefined,
		data: { status: "created", link: link.toString() },
	};
};

export default transactional(createLink);
